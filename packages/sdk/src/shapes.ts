/**
 * Geometry helpers that build `Path.d` strings and layouts in plain JS (no protocol involved). Angles are in
 * degrees, 0 = 12 o'clock, growing clockwise (gauge convention). Numbers are rounded to 2 decimals to keep `d`
 * small (`Path.d` is capped at 8 KB). All functions are deterministic.
 */

const r2 = (n: number) => String(Math.round(n * 100) / 100);

function polar(cx: number, cy: number, r: number, deg: number): [number, number] {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}

/**
 * An arc from `startDeg` to `endDeg` (clockwise) around (cx, cy). Without `inner` it's an open stroke path;
 * with `inner` (< r) it's a closed annular sector to fill. A sweep of 360° or more draws a full circle/ring.
 */
export function arcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number, opts: { inner?: number } = {}): string {
  let sweep = endDeg - startDeg;
  if (sweep <= 0) return "";
  if (sweep >= 360) {
    // A full circle as two half arcs: exact at any start angle and centre (a 359.99° arc with rounded
    // endpoints leaves the arc's centre ambiguous).
    const circle = (rad: number, cw: 0 | 1) => {
      const [ax, ay] = polar(cx, cy, rad, startDeg), [bx, by] = polar(cx, cy, rad, startDeg + 180);
      return `M${r2(ax)} ${r2(ay)}A${r2(rad)} ${r2(rad)} 0 1 ${cw} ${r2(bx)} ${r2(by)}A${r2(rad)} ${r2(rad)} 0 1 ${cw} ${r2(ax)} ${r2(ay)}Z`;
    };
    const inner = opts.inner;
    // A ring: the inner circle runs the other way, so a nonzero fill leaves the hole.
    return inner !== undefined && inner > 0 ? `${circle(r, 1)} ${circle(inner, 0)}` : circle(r, 1);
  }
  const end = startDeg + sweep;
  const large = sweep > 180 ? 1 : 0;
  const [x0, y0] = polar(cx, cy, r, startDeg), [x1, y1] = polar(cx, cy, r, end);
  let d = `M${r2(x0)} ${r2(y0)}A${r2(r)} ${r2(r)} 0 ${large} 1 ${r2(x1)} ${r2(y1)}`;
  const inner = opts.inner;
  if (inner === undefined) return d;
  const [ix1, iy1] = polar(cx, cy, inner, end), [ix0, iy0] = polar(cx, cy, inner, startDeg);
  d += `L${r2(ix1)} ${r2(iy1)}`;
  if (inner > 0) d += `A${r2(inner)} ${r2(inner)} 0 ${large} 0 ${r2(ix0)} ${r2(iy0)}`;
  return d + "Z";
}

export interface RingSegment { index: number; value: number; startDeg: number; endDeg: number; d: string }

/**
 * Splits a ring (or a gauge arc: `start` + `sweep`) into segments proportional to `values` (donuts,
 * power distribution). `gap` (degrees) is left between segments. Zero/negative values get no segment.
 */
export function ringSegments(
  values: readonly number[],
  opts: { cx: number; cy: number; r: number; inner?: number; start?: number; sweep?: number; gap?: number },
): RingSegment[] {
  const { cx, cy, r, inner, start = 0, sweep = 360, gap = 0 } = opts;
  const vals = values.map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
  const total = vals.reduce((a, b) => a + b, 0);
  const n = vals.filter((v) => v > 0).length;
  if (!total || !n) return [];
  const gaps = sweep >= 360 ? n : n - 1;
  const usable = Math.max(0, sweep - gap * gaps);
  const out: RingSegment[] = [];
  let at = start;
  vals.forEach((v, index) => {
    if (!v) return;
    const len = (v / total) * usable;
    const opt = inner === undefined ? {} : { inner };
    out.push({ index, value: v, startDeg: at, endDeg: at + len, d: arcPath(cx, cy, r, at, at + len, opt) });
    at += len + gap;
  });
  return out;
}

export type Point = readonly [number, number];

/**
 * A polyline (or, with `smooth`, a Catmull-Rom curve as cubic Béziers) through `points`. A `null` point breaks
 * the line (a gap). `close` closes each run.
 */
export function polylinePath(points: readonly (Point | null)[], opts: { smooth?: boolean; close?: boolean } = {}): string {
  const runs: Point[][] = [[]];
  for (const p of points) {
    if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) { if (runs[runs.length - 1]!.length) runs.push([]); }
    else runs[runs.length - 1]!.push(p);
  }
  let d = "";
  for (const run of runs) {
    if (!run.length) continue;
    d += `M${r2(run[0]![0])} ${r2(run[0]![1])}`;
    for (let i = 1; i < run.length; i++) {
      const p = run[i]!;
      if (!opts.smooth || run.length < 3) { d += `L${r2(p[0])} ${r2(p[1])}`; continue; }
      const p0 = run[i - 2] ?? run[i - 1]!, p1 = run[i - 1]!, p3 = run[i + 1] ?? p;
      const c1x = p1[0] + (p[0] - p0[0]) / 6, c1y = p1[1] + (p[1] - p0[1]) / 6;
      const c2x = p[0] - (p3[0] - p1[0]) / 6, c2y = p[1] - (p3[1] - p1[1]) / 6;
      d += `C${r2(c1x)} ${r2(c1y)} ${r2(c2x)} ${r2(c2y)} ${r2(p[0])} ${r2(p[1])}`;
    }
    if (opts.close) d += "Z";
  }
  return d;
}

export interface SankeyInput {
  nodes: readonly { id: string }[];
  links: readonly { source: string; target: string; value: number }[];
}
export interface SankeyNode { id: string; layer: number; value: number; x0: number; x1: number; y0: number; y1: number }
export interface SankeyLink {
  source: string; target: string; value: number;
  /** Band thickness, in layout units. */
  width: number;
  /** A closed ribbon to fill. */
  d: string;
  /** The ribbon's centre line, to stroke with `width` instead. */
  centerline: string;
}

/**
 * Sankey layout (energy flows): nodes in layers by longest path from the sources, stacked top-down in input order,
 * one vertical scale for all layers; links as ribbons. Links that would close a cycle are dropped.
 */
export function sankeyLayout(
  input: SankeyInput,
  opts: { width: number; height: number; nodeWidth?: number; nodePadding?: number },
): { nodes: SankeyNode[]; links: SankeyLink[] } {
  const { width, height, nodeWidth = 8, nodePadding = 8 } = opts;
  const ids = input.nodes.map((n) => n.id);
  const known = new Set(ids);
  const links = input.links.filter((l) => known.has(l.source) && known.has(l.target) && l.source !== l.target && l.value > 0);
  // Layers: longest path, ignoring links that would close a cycle (DFS back edges).
  const out = new Map<string, typeof links>(ids.map((id) => [id, []]));
  for (const l of links) out.get(l.source)!.push(l);
  const state = new Map<string, 1 | 2>();
  const kept: typeof links = [];
  const visit = (id: string) => {
    state.set(id, 1);
    for (const l of out.get(id)!) {
      const s = state.get(l.target);
      if (s === 1) continue; // back edge
      kept.push(l);
      if (!s) visit(l.target);
    }
    state.set(id, 2);
  };
  for (const id of ids) if (!state.has(id)) visit(id);
  const layer = new Map<string, number>(ids.map((id) => [id, 0]));
  for (let pass = 0; pass < ids.length; pass++) {
    let changed = false;
    for (const l of kept) if (layer.get(l.target)! < layer.get(l.source)! + 1) { layer.set(l.target, layer.get(l.source)! + 1); changed = true; }
    if (!changed) break;
  }
  const inSum = new Map<string, number>(), outSum = new Map<string, number>();
  for (const l of kept) {
    outSum.set(l.source, (outSum.get(l.source) ?? 0) + l.value);
    inSum.set(l.target, (inSum.get(l.target) ?? 0) + l.value);
  }
  const value = (id: string) => Math.max(inSum.get(id) ?? 0, outSum.get(id) ?? 0);
  const layers = Math.max(0, ...layer.values()) + 1;
  const byLayer: string[][] = Array.from({ length: layers }, () => []);
  for (const id of ids) byLayer[layer.get(id)!]!.push(id);
  let ky = Infinity;
  for (const col of byLayer) {
    const sum = col.reduce((a, id) => a + value(id), 0);
    if (sum > 0) ky = Math.min(ky, (height - (col.length - 1) * nodePadding) / sum);
  }
  if (!Number.isFinite(ky) || ky < 0) ky = 0;
  const step = layers > 1 ? (width - nodeWidth) / (layers - 1) : 0;
  const nodes = new Map<string, SankeyNode>();
  for (const [li, col] of byLayer.entries()) {
    const used = col.reduce((a, id) => a + value(id) * ky, 0) + (col.length - 1) * nodePadding;
    let y = Math.max(0, (height - used) / 2);
    for (const id of col) {
      const h = value(id) * ky;
      nodes.set(id, { id, layer: li, value: value(id), x0: li * step, x1: li * step + nodeWidth, y0: y, y1: y + h });
      y += h + nodePadding;
    }
  }
  // Link offsets: a node's outgoing links ordered by target y, incoming by source y.
  const sy = new Map<string, number>(), ty = new Map<string, number>();
  const result: SankeyLink[] = kept.map((l) => ({ source: l.source, target: l.target, value: l.value, width: l.value * ky, d: "", centerline: "" }));
  const startY = new Map<SankeyLink, number>();
  for (const link of [...result].sort((a, b) => nodes.get(a.target)!.y0 - nodes.get(b.target)!.y0)) {
    const off = sy.get(link.source) ?? 0;
    sy.set(link.source, off + link.width);
    startY.set(link, nodes.get(link.source)!.y0 + off);
  }
  for (const link of [...result].sort((a, b) => nodes.get(a.source)!.y0 - nodes.get(b.source)!.y0)) {
    const s = nodes.get(link.source)!, t = nodes.get(link.target)!;
    const off = ty.get(link.target) ?? 0;
    ty.set(link.target, off + link.width);
    const ys = startY.get(link)!, yt = t.y0 + off, w = link.width;
    const x0 = s.x1, x1 = t.x0, xm = (x0 + x1) / 2;
    link.d = `M${r2(x0)} ${r2(ys)}C${r2(xm)} ${r2(ys)} ${r2(xm)} ${r2(yt)} ${r2(x1)} ${r2(yt)}`
      + `L${r2(x1)} ${r2(yt + w)}C${r2(xm)} ${r2(yt + w)} ${r2(xm)} ${r2(ys + w)} ${r2(x0)} ${r2(ys + w)}Z`;
    link.centerline = `M${r2(x0)} ${r2(ys + w / 2)}C${r2(xm)} ${r2(ys + w / 2)} ${r2(xm)} ${r2(yt + w / 2)} ${r2(x1)} ${r2(yt + w / 2)}`;
  }
  return { nodes: ids.map((id) => nodes.get(id)!), links: result };
}

export interface ForceNode { id: string; x: number; y: number }

/**
 * Force-directed graph layout (Fruchterman–Reingold) for network maps. Deterministic: nodes start on a
 * sunflower spiral in input order. Cost is O(n² · iterations); keep n ≤ ~200 so a render stays well under the
 * watchdog (or lower `iterations`). Nodes may be pinned with `fixed`.
 *
 * The layout runs unbounded and is then scaled to fill the frame (inside `padding`; each side on its own, up to
 * 2:1), so big trees don't pile up on the border: with no pinned node it is centred, with one it is scaled around
 * that node. With two or more
 * pinned nodes, nodes are clamped to the frame on every step instead.
 */
export function forceLayout(
  input: { nodes: readonly { id: string; fixed?: { x: number; y: number } }[]; links: readonly { source: string; target: string }[] },
  opts: { width: number; height: number; iterations?: number; padding?: number },
): ForceNode[] {
  const { width, height, iterations = 200, padding = 10 } = opts;
  const n = input.nodes.length;
  if (!n) return [];
  const index = new Map(input.nodes.map((v, i) => [v.id, i]));
  const xs = new Float64Array(n), ys = new Float64Array(n);
  const golden = Math.PI * (3 - Math.sqrt(5));
  const w = Math.max(1, width - 2 * padding), h = Math.max(1, height - 2 * padding);
  input.nodes.forEach((v, i) => {
    const rr = Math.sqrt((i + 0.5) / n) / 2;
    xs[i] = v.fixed?.x ?? padding + w / 2 + rr * w * Math.cos(i * golden);
    ys[i] = v.fixed?.y ?? padding + h / 2 + rr * h * Math.sin(i * golden);
  });
  const edges = input.links.flatMap((l) => {
    const a = index.get(l.source), b = index.get(l.target);
    return a === undefined || b === undefined || a === b ? [] : [[a, b] as const];
  });
  const clamp = input.nodes.filter((v) => v.fixed).length > 1;
  const k = Math.sqrt((w * h) / n);
  const dx = new Float64Array(n), dy = new Float64Array(n);
  let temp = Math.max(w, h) / 10;
  const cool = temp / (iterations + 1);
  for (let it = 0; it < iterations; it++) {
    dx.fill(0); dy.fill(0);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let ex = xs[i]! - xs[j]!, ey = ys[i]! - ys[j]!;
        let d2 = ex * ex + ey * ey;
        if (d2 < 1e-6) { ex = 0.01 * (i - j); ey = 0.01; d2 = ex * ex + ey * ey; }
        const f = (k * k) / d2;
        dx[i]! += ex * f; dy[i]! += ey * f; dx[j]! -= ex * f; dy[j]! -= ey * f;
      }
    }
    for (const [a, b] of edges) {
      const ex = xs[a]! - xs[b]!, ey = ys[a]! - ys[b]!;
      const d = Math.sqrt(ex * ex + ey * ey) || 0.01;
      const f = d / k;
      dx[a]! -= ex * f; dy[a]! -= ey * f; dx[b]! += ex * f; dy[b]! += ey * f;
    }
    for (let i = 0; i < n; i++) {
      if (input.nodes[i]!.fixed) continue;
      const d = Math.sqrt(dx[i]! * dx[i]! + dy[i]! * dy[i]!) || 1;
      const m = Math.min(d, temp);
      xs[i] = xs[i]! + (dx[i]! / d) * m;
      ys[i] = ys[i]! + (dy[i]! / d) * m;
      if (clamp) {
        xs[i] = Math.min(padding + w, Math.max(padding, xs[i]!));
        ys[i] = Math.min(padding + h, Math.max(padding, ys[i]!));
      }
    }
    temp -= cool;
  }
  if (!clamp && n > 1) {
    // Scale around the pinned node (or the bounding box centre) so the outermost nodes touch the frame. Each side
    // of the anchor scales on its own, but none more than twice the tightest, so the shape stays recognisable.
    const pin = input.nodes.findIndex((v) => v.fixed);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) {
      x0 = Math.min(x0, xs[i]!); x1 = Math.max(x1, xs[i]!); y0 = Math.min(y0, ys[i]!); y1 = Math.max(y1, ys[i]!);
    }
    const ax = pin >= 0 ? xs[pin]! : (x0 + x1) / 2, ay = pin >= 0 ? ys[pin]! : (y0 + y1) / 2;
    const tx = pin >= 0 ? ax : padding + w / 2, ty = pin >= 0 ? ay : padding + h / 2;
    const side = (room: number, extent: number) => (extent > 1e-9 ? room / extent : Infinity);
    const k4 = [
      side(tx - padding, ax - x0), side(padding + w - tx, x1 - ax), side(ty - padding, ay - y0), side(padding + h - ty, y1 - ay),
    ];
    const tight = Math.min(...k4);
    const [kl, kr, kt, kb] = k4.map((v) => (Number.isFinite(tight) ? Math.min(v, 2 * tight) : 1)) as [number, number, number, number];
    for (let i = 0; i < n; i++) {
      const ex = xs[i]! - ax, ey = ys[i]! - ay;
      xs[i] = Math.min(padding + w, Math.max(padding, tx + ex * (ex < 0 ? kl : kr)));
      ys[i] = Math.min(padding + h, Math.max(padding, ty + ey * (ey < 0 ? kt : kb)));
    }
    if (pin >= 0) { xs[pin] = input.nodes[pin]!.fixed!.x; ys[pin] = input.nodes[pin]!.fixed!.y; }
  }
  return input.nodes.map((v, i) => ({ id: v.id, x: Math.round(xs[i]! * 100) / 100, y: Math.round(ys[i]! * 100) / 100 }));
}
