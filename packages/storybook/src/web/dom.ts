/// <reference lib="dom" />
// The node tree → DOM, drawn like the app's PluginNodeView: same layout defaults, type styles and colour tokens.
// Built with createElement/textContent and CSSOM only (no innerHTML, no style attributes), so it runs under the
// catalog's CSP with Trusted Types.
import { arcPath, polylinePath, type Point } from "@homatic/sdk";
import type { Rendered, TreeNode } from "@homatic/testing";

export type SwipeDirection = "up" | "down" | "left" | "right";

/** What the DOM can do back to the card; each mirrors one `Rendered` interaction of @homatic/testing. */
export interface Interact {
  press(n: TreeNode): void;
  toggle(n: TreeNode, value: boolean): void;
  longPress(n: TreeNode): void;
  doubleTap(n: TreeNode): void;
  tapAt(n: TreeNode, x: number, y: number): void;
  dragAt(n: TreeNode, x: number, y: number, phase: "changed" | "ended"): void;
  pressStart(n: TreeNode): void;
  pressEnd(n: TreeNode): void;
  swipe(n: TreeNode, direction: SwipeDirection): void;
  /** Pager `onIndexChange`. */
  page(n: TreeNode, index: number): void;
  /** Slider release: `onChange` then `onEnd` with `value`. */
  slide(n: TreeNode, value: number): void;
  /** Picker / DatePicker `onChange`. */
  pick(n: TreeNode, value: string): void;
  /** TextField `onChange`, then `onSubmit` when `submit`. */
  type(n: TreeNode, value: string, submit: boolean): void;
  /** Chart `onSelect`. */
  select(n: TreeNode, series: number, index: number): void;
  /** Modal `onDismiss`. */
  dismiss(n: TreeNode): void;
}

const SVG = "http://www.w3.org/2000/svg";

/** `mdi:name` → SVG path data (only the icons the plugins use are bundled). */
export type IconPaths = Record<string, string>;

/** iOS default spacing between stack children when `spacing` isn't set. */
const DEFAULT_SPACING = 8;

let rendered: Rendered | undefined;

export function renderTree(r: Rendered, icons: IconPaths, interact: Interact | undefined): HTMLElement {
  rendered = r;
  const root = el("div", "hm-root");
  for (const c of r.tree.root.children) root.append(node(c, "VStack", icons, interact));
  return root;
}

/**
 * Shares an overflowing HStack's width like SwiftUI rather than CSS flex: the least flexible children (a short "Fan"
 * label, a value) get their full width first and only the longest ones are cut. CSS would shrink every child in
 * proportion, truncating "Fan" to "F." next to a long name. Runs after the tree is in the page; parents first.
 */
export function fitRows(root: HTMLElement) {
  for (const row of root.querySelectorAll<HTMLElement>(".hm-hstack:not(.hm-scroll)")) {
    // Modals and overlays take no room in the row natively.
    const kids = ([...row.children] as HTMLElement[]).filter((k) => !/^hm-modal/.test(k.className) && !["fixed", "absolute"].includes(getComputedStyle(k).position) && getComputedStyle(k).display !== "none");
    if (kids.length < 2) continue;
    const cs = getComputedStyle(row);
    const gap = parseFloat(cs.columnGap) || 0;
    const avail = row.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - gap * (kids.length - 1);
    const fixed = (k: HTMLElement) => k.style.width !== "" || k.classList.contains("hm-icon") || k.classList.contains("hm-toggle");
    const ideal = kids.map((k) => {
      if (k.classList.contains("hm-spacer")) return parseFloat(getComputedStyle(k).minWidth) || 0;
      if (fixed(k)) return k.getBoundingClientRect().width;
      const { flex, width } = k.style;
      k.style.flex = "none"; k.style.width = "max-content";
      const w = k.getBoundingClientRect().width;
      k.style.flex = flex; k.style.width = width;
      return w;
    });
    if (ideal.reduce((a, b) => a + b, 0) <= avail + 0.5) continue;
    let left = avail;
    const flexible: number[] = [];
    kids.forEach((k, i) => { if (k.classList.contains("hm-spacer") || fixed(k)) left -= ideal[i]!; else flexible.push(i); });
    // A child never gets narrower than the widest fixed-size thing inside it (an icon, a framed stack); text can be cut.
    const least = (k: HTMLElement) => Math.max(0, ...[...k.querySelectorAll<HTMLElement>(".hm-icon, .hm-toggle, [style*='width:']")].map((d) => d.getBoundingClientRect().width));
    const mins = kids.map((k, i) => (flexible.includes(i) ? Math.min(least(k), ideal[i]!) : 0));
    flexible.sort((a, b) => ideal[a]! - ideal[b]!);
    flexible.forEach((i, n) => {
      const rest = flexible.slice(n + 1).reduce((a, j) => a + mins[j]!, 0);
      const w = Math.max(mins[i]!, Math.min(ideal[i]!, left / (flexible.length - n), left - rest));
      left -= w;
      kids[i]!.style.flex = `0 0 ${w}px`; kids[i]!.style.minWidth = "0";
    });
  }
}

/** The page each Pager (by node id) last showed: the DOM is rebuilt on every render, the slide starts from there. */
const pagerAt = new Map<number, number>();

/**
 * A scroll-snap strip like the host's paging ScrollView: wheel/trackpad/touch scroll natively, a mouse drags it, and
 * a settled scroll on another page reports `onIndexChange`. No `loop` wrap on the web (the ends just stop).
 */
function pager(n: TreeNode, icons: IconPaths, interact: Interact | undefined): HTMLElement {
  const vertical = str(n, "axis") === "vertical";
  const per = Math.min(Math.max(Math.round(num(n, "pagesVisible") ?? 1), 1), 6);
  const gap = num(n, "spacing") ?? 0;
  const count = n.children.length;
  const last = Math.max(count - per, 0);
  const index = Math.min(Math.max(Math.round(num(n, "index") ?? 0), 0), last);
  const e = el("div", vertical ? "hm-pager hm-pager-v" : "hm-pager hm-pager-h");
  e.setAttribute("aria-label", str(n, "accessibilityLabel") ?? "");
  e.style.gap = `${gap}px`;
  for (const c of n.children) {
    const page = el("div", "hm-page hm-vstack");
    page.style.flexBasis = `calc((100% - ${gap * (per - 1)}px) / ${per})`;
    page.append(node(c, "VStack", icons, interact));
    e.append(page);
  }
  const off = n.props.disabled === true || !interact;
  if (off) e.classList.add("hm-pager-off");
  const step = () => (vertical ? (e.children[0] as HTMLElement | undefined)?.offsetHeight ?? 0 : (e.children[0] as HTMLElement | undefined)?.offsetWidth ?? 0) + gap;
  const at = () => { const s = step(); return s > 0 ? Math.min(Math.max(Math.round((vertical ? e.scrollTop : e.scrollLeft) / s), 0), last) : index; };
  const go = (k: number, smooth: boolean) => e.scrollTo({ [vertical ? "top" : "left"]: k * step(), behavior: smooth ? "smooth" : "instant" });
  // After renderTree's caller put the tree in the page, before it's painted: jump to the previous page, slide to `index`.
  queueMicrotask(() => {
    if (vertical) e.style.height = `${Math.max(0, ...[...e.children].map((p) => (p.firstElementChild as HTMLElement | null)?.offsetHeight ?? 0))}px`;
    const from = Math.min(pagerAt.get(n.id) ?? index, last);
    go(from, false);
    if (from !== index) go(index, true);
    pagerAt.set(n.id, index);
  });
  if (off) return e;
  const settled = () => {
    const k = at();
    if (k === (pagerAt.get(n.id) ?? index)) return;
    pagerAt.set(n.id, k);
    interact!.page(n, k);
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  e.addEventListener("scroll", () => { clearTimeout(timer); timer = setTimeout(settled, 120); });
  // A mouse doesn't drag a scroll container; do it by hand, then snap like the host (a short flick turns the page).
  let drag: { p: number; s: number; id: number; moved: boolean } | undefined;
  e.addEventListener("pointerdown", (ev) => {
    if (ev.pointerType !== "mouse" || ev.button !== 0) return;
    drag = { p: vertical ? ev.clientY : ev.clientX, s: vertical ? e.scrollTop : e.scrollLeft, id: ev.pointerId, moved: false };
  });
  e.addEventListener("pointermove", (ev) => {
    if (!drag) return;
    const d = (vertical ? ev.clientY : ev.clientX) - drag.p;
    if (!drag.moved && Math.abs(d) < 6) return;
    if (!drag.moved) { drag.moved = true; e.setPointerCapture(drag.id); e.classList.add("hm-pager-drag"); }
    if (vertical) e.scrollTop = drag.s - d; else e.scrollLeft = drag.s - d;
  });
  const up = (ev: PointerEvent) => {
    if (!drag) return;
    const d = drag, moved = (vertical ? ev.clientY : ev.clientX) - d.p;
    drag = undefined;
    if (!d.moved) return;
    e.classList.remove("hm-pager-drag");
    const from = Math.round(d.s / Math.max(step(), 1));
    const k = Math.abs(moved) > step() * 0.15 ? from + (moved < 0 ? 1 : -1) : from;
    go(Math.min(Math.max(k, 0), last), true);
    // The drag's own click must not press a control on the page.
    e.addEventListener("click", (c) => { c.stopPropagation(); c.preventDefault(); }, { capture: true, once: true });
  };
  e.addEventListener("pointerup", up);
  e.addEventListener("pointercancel", up);
  return e;
}

function el(tag: string, cls: string): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  return e;
}

const num = (n: TreeNode, k: string) => (typeof n.props[k] === "number" ? (n.props[k] as number) : undefined);
const str = (n: TreeNode, k: string) => (typeof n.props[k] === "string" ? (n.props[k] as string) : undefined);
const has = (n: TreeNode, k: string) => n.props[k] !== undefined;
const arr = <T,>(n: TreeNode, k: string) => (Array.isArray(n.props[k]) ? (n.props[k] as unknown as T[]) : undefined);
const TOKENS = new Set(["primary", "secondary", "accent", "on", "off", "success", "warning", "error"]);
/** A colour prop value → CSS (tokens are the theme's custom properties). */
function css(v: string | undefined, fallback = "currentColor"): string {
  if (!v) return fallback;
  if (v === "none") return "none";
  return TOKENS.has(v) ? `var(--${v})` : /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(v) ? v : fallback;
}
/** Foreground: tokens via their class, hex inline. */
function fg(e: Element, v: string | undefined) {
  if (v && !TOKENS.has(v)) { (e as HTMLElement).style.color = css(v); return; }
  e.classList.add(`hm-fg-${v ?? "primary"}`);
}
function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}
const PALETTE = ["accent", "success", "warning", "error", "on", "secondary", "primary", "off"];
const ALIGN9: Record<string, [string, string]> = {
  topLeading: ["start", "start"], top: ["start", "center"], topTrailing: ["start", "end"],
  leading: ["center", "start"], center: ["center", "center"], trailing: ["center", "end"],
  bottomLeading: ["end", "start"], bottom: ["end", "center"], bottomTrailing: ["end", "end"],
};
const label = (n: TreeNode) => n.children.map((c) => String(c.props.value ?? "")).join("");

/**
 * Whether a node takes all the space offered along an axis, like SwiftUI: a stack with a Spacer along its own axis
 * does, and so does any stack holding such a child (an HStack with a Spacer widens every VStack around it).
 */
const WRAPPERS = ["Pressable", "ZStack", "Swipe"];

/** Sizes a stack or wrapper in its parent like SwiftUI: greedy along the parent's axis grows, across it stretches. */
function fill(e: HTMLElement, n: TreeNode, parent: string) {
  if (parent === "ZStack") {
    if (greedy(n, "HStack")) e.style.justifySelf = "stretch";
    if (greedy(n, "VStack")) e.style.alignSelf = "stretch";
    return;
  }
  const along = parent === "HStack" ? "HStack" : "VStack";
  const across = along === "HStack" ? "VStack" : "HStack";
  if (greedy(n, along)) { e.style.flex = "1 1 auto"; e.style.minWidth = "0"; }
  if (greedy(n, across)) e.style.alignSelf = "stretch";
}

function greedy(n: TreeNode, axis: "HStack" | "VStack"): boolean {
  if (axis === "HStack" ? n.props.fillWidth === true : n.props.fillHeight === true) return true;
  // A fixed frame wins over greedy content, like SwiftUI's .frame(width:height:).
  if (num(n, axis === "HStack" ? "width" : "height") !== undefined) return false;
  // A card from the config is as wide as offered, like a card in the app's dashboard column.
  if (n.type === "ChildCard") return axis === "HStack";
  // Wrappers (a Pressable around a row, a ZStack layer) take their content's size, greedy or not.
  if (WRAPPERS.includes(n.type)) return n.children.some((c) => greedy(c, axis));
  if (n.type !== "HStack" && n.type !== "VStack") return false;
  return n.children.some((c) => (c.type === "Spacer" && n.type === axis) || greedy(c, axis));
}

function node(n: TreeNode, parent: string, icons: IconPaths, interact: Interact | undefined): HTMLElement {
  let e: HTMLElement;
  switch (n.type) {
    case "VStack":
    case "HStack": {
      e = el("div", n.type === "VStack" ? "hm-vstack" : "hm-hstack");
      e.style.gap = `${num(n, "spacing") ?? DEFAULT_SPACING}px`;
      const a = str(n, "align");
      e.style.alignItems = n.type === "VStack"
        ? ({ center: "center", trailing: "flex-end" } as Record<string, string>)[a ?? ""] ?? "flex-start"
        : ({ top: "flex-start", bottom: "flex-end" } as Record<string, string>)[a ?? ""] ?? "center";
      for (const c of n.children) e.append(node(c, n.type, icons, interact));
      fill(e, n, parent);
      break;
    }
    case "Text": {
      e = el("span", `hm-text hm-text-${str(n, "style") ?? "body"}`);
      const w = str(n, "weight");
      if (w) e.classList.add(`hm-weight-${w}`);
      fg(e, str(n, "color"));
      const size = num(n, "size");
      if (size) e.style.fontSize = `${size}px`;
      if (n.props.monospacedDigit === true) e.style.fontVariantNumeric = "tabular-nums";
      const ta = str(n, "alignment");
      if (ta) e.style.textAlign = ({ leading: "start", center: "center", trailing: "end" } as Record<string, string>)[ta] ?? "start";
      const lines = num(n, "lineLimit");
      if (lines) { e.classList.add("hm-clamp"); e.style.setProperty("-webkit-line-clamp", String(lines)); }
      e.textContent = label(n);
      break;
    }
    case "Icon": {
      e = el("span", "hm-icon");
      fg(e, str(n, "color"));
      const size = num(n, "size") ?? 17;
      e.style.width = e.style.height = `${size}px`;
      const name = str(n, "name") ?? "";
      const svg = document.createElementNS(SVG, "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("aria-hidden", "true");
      const path = document.createElementNS(SVG, "path");
      const d = icons[name];
      if (d) path.setAttribute("d", d);
      else { e.classList.add("hm-icon-unknown"); e.title = `${name} (not bundled)`; path.setAttribute("d", icons["mdi:help-circle-outline"] ?? ""); }
      svg.append(path);
      e.append(svg);
      break;
    }
    case "Button": {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `hm-button hm-button-${str(n, "variant") ?? "plain"}`;
      b.textContent = label(n);
      b.disabled = n.props.disabled === true || !interact;
      b.setAttribute("aria-label", str(n, "accessibilityLabel") ?? label(n));
      b.addEventListener("click", () => interact?.press(n));
      e = b;
      break;
    }
    case "Toggle": {
      const t = document.createElement("input");
      t.type = "checkbox";
      t.setAttribute("role", "switch");
      t.className = "hm-toggle";
      t.checked = n.props.value === true;
      t.disabled = n.props.disabled === true || !interact;
      t.setAttribute("aria-label", str(n, "accessibilityLabel") ?? "");
      t.addEventListener("change", () => interact?.toggle(n, t.checked));
      e = t;
      break;
    }
    case "Spacer": {
      e = el("span", "hm-spacer");
      const min = num(n, "minLength") ?? DEFAULT_SPACING;
      if (parent === "HStack") e.style.minWidth = `${min}px`; else e.style.minHeight = `${min}px`;
      return e;
    }
    case "ZStack": {
      e = el("div", "hm-zstack");
      const [v, hz] = ALIGN9[str(n, "align") ?? "center"] ?? ["center", "center"];
      e.style.alignItems = v; e.style.justifyItems = hz;
      for (const c of n.children) e.append(node(c, "ZStack", icons, interact));
      fill(e, n, parent);
      break;
    }
    case "ScrollView": {
      const horizontal = str(n, "axis") === "horizontal";
      e = el("div", horizontal ? "hm-scroll hm-hstack" : "hm-scroll hm-vstack");
      e.style.gap = `${num(n, "spacing") ?? DEFAULT_SPACING}px`;
      const mh = num(n, "maxHeight");
      if (mh !== undefined) e.style.maxHeight = `${mh}px`;
      if (n.props.showsIndicators === false) e.classList.add("hm-scroll-bare");
      e.style.alignSelf = "stretch";
      for (const c of n.children) e.append(node(c, horizontal ? "HStack" : "VStack", icons, interact));
      break;
    }
    case "Pressable": {
      e = el("div", "hm-pressable hm-vstack");
      e.setAttribute("role", "button");
      const off = n.props.disabled === true || !interact;
      if (!off) e.tabIndex = 0;
      e.setAttribute("aria-label", str(n, "accessibilityLabel") ?? "");
      for (const c of n.children) e.append(node(c, "VStack", icons, interact));
      fill(e, n, parent);
      if (!off && interact) {
        let timer: ReturnType<typeof setTimeout> | undefined, long = false, clicks = 0;
        e.addEventListener("pointerdown", () => {
          long = false;
          if (has(n, "onLongPress")) timer = setTimeout(() => { long = true; interact.longPress(n); }, 500);
        });
        const cancel = () => clearTimeout(timer);
        e.addEventListener("pointerup", cancel);
        e.addEventListener("pointerleave", cancel);
        if (has(n, "onPressStart") || has(n, "onPressEnd")) {
          let down = false;
          e.addEventListener("pointerdown", () => { down = true; if (has(n, "onPressStart")) interact.pressStart(n); });
          const up = () => { if (down) { down = false; if (has(n, "onPressEnd")) interact.pressEnd(n); } };
          e.addEventListener("pointerup", up);
          e.addEventListener("pointerleave", up);
        }
        if (has(n, "onDragLocation")) {
          // Throttled like the host: at most one `changed` per animation frame, then `ended` on release.
          let dragging = false, frame = 0;
          const at = (ev: PointerEvent, phase: "changed" | "ended") => {
            const box = e.getBoundingClientRect();
            if (box.width && box.height) interact.dragAt(n, (ev.clientX - box.left) / box.width, (ev.clientY - box.top) / box.height, phase);
          };
          e.addEventListener("pointerdown", (ev) => { dragging = true; e.setPointerCapture(ev.pointerId); });
          e.addEventListener("pointermove", (ev) => {
            if (!dragging || frame) return;
            frame = requestAnimationFrame(() => { frame = 0; at(ev, "changed"); });
          });
          e.addEventListener("pointerup", (ev) => { if (dragging) { dragging = false; at(ev, "ended"); } });
        }
        e.addEventListener("click", (ev) => {
          if (long) return;
          const box = e.getBoundingClientRect();
          const tap = () => {
            if (has(n, "onTapLocation") && box.width && box.height) {
              interact.tapAt(n, Math.min(1, Math.max(0, (ev.clientX - box.left) / box.width)), Math.min(1, Math.max(0, (ev.clientY - box.top) / box.height)));
            }
            if (has(n, "onPress")) interact.press(n);
          };
          if (!has(n, "onDoubleTap")) { tap(); return; }
          // Like the host: a single tap waits for a possible second one.
          if (++clicks === 2) { clicks = 0; interact.doubleTap(n); return; }
          setTimeout(() => { if (clicks === 1) tap(); clicks = 0; }, 250);
        });
      }
      break;
    }
    case "Swipe": {
      e = el("div", "hm-swipe hm-vstack");
      e.setAttribute("aria-label", str(n, "accessibilityLabel") ?? "");
      for (const c of n.children) e.append(node(c, "VStack", icons, interact));
      fill(e, n, parent);
      if (n.props.disabled !== true && interact) {
        let start: [number, number] | undefined;
        e.addEventListener("pointerdown", (ev) => { start = [ev.clientX, ev.clientY]; });
        e.addEventListener("pointerup", (ev) => {
          if (!start) return;
          const dx = ev.clientX - start[0], dy = ev.clientY - start[1];
          start = undefined;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) { if (has(n, "onPress")) interact.press(n); return; }
          interact.swipe(n, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
        });
      }
      break;
    }
    case "Pager": {
      e = pager(n, icons, interact);
      fill(e, n, parent);
      break;
    }
    case "Slider": {
      const s = document.createElement("input");
      s.type = "range";
      s.className = "hm-slider";
      const min = num(n, "min") ?? 0, max = num(n, "max") ?? 1, step = num(n, "step") ?? 0;
      s.min = String(min); s.max = String(max); s.step = step > 0 ? String(step) : "any";
      s.value = String(num(n, "value") ?? min);
      s.disabled = n.props.disabled === true || !interact;
      s.setAttribute("aria-label", str(n, "accessibilityLabel") ?? "");
      if (str(n, "orientation") === "vertical") s.classList.add("hm-slider-vertical");
      s.style.accentColor = css(str(n, "color"), "var(--accent)");
      const track = str(n, "trackStyle");
      const grad = arr<string>(n, "gradient");
      if (track === "gradient" && grad?.length) { s.classList.add("hm-slider-track"); s.style.background = `linear-gradient(to right, ${grad.map((c) => css(c)).join(", ")})`; }
      else if (track && track !== "plain") s.classList.add("hm-slider-track", `hm-slider-${track}`);
      const t = num(n, "thickness");
      if (t) s.style.height = `${t}px`;
      s.addEventListener("change", () => interact?.slide(n, Number(s.value)));
      e = s;
      if (n.props.thumb === false) {
        // A fill bar: the track with the active part filled (or, on a coloured track, the rest dimmed), and the
        // range input on top, invisible, for dragging.
        const vertical = str(n, "orientation") === "vertical";
        const frac = max > min ? Math.max(0, Math.min(1, ((num(n, "value") ?? min) - min) / (max - min))) : 0;
        const bar = el("div", "hm-fillslider");
        bar.style.height = `${t ?? 8}px`;
        if (vertical) { bar.style.width = `${t ?? 8}px`; bar.style.height = "160px"; }
        const coloured = track && track !== "plain";
        if (track === "gradient" && grad?.length) bar.style.background = `linear-gradient(to ${vertical ? "top" : "right"}, ${grad.map((c) => css(c)).join(", ")})`;
        else if (coloured) bar.classList.add("hm-slider-track", `hm-slider-${track}`);
        const fillEl = el("div", coloured ? "hm-fillslider-rest" : "hm-fillslider-fill");
        const part = coloured ? 1 - frac : frac;
        if (vertical) { fillEl.style.height = `${part * 100}%`; fillEl.style.width = "100%"; fillEl.style[coloured ? "top" : "bottom"] = "0"; }
        else { fillEl.style.width = `${part * 100}%`; fillEl.style[coloured ? "right" : "left"] = "0"; }
        if (!coloured) fillEl.style.background = css(str(n, "color"), "var(--accent)");
        s.classList.add("hm-fillslider-input");
        s.style.height = "100%";
        bar.append(fillEl, s);
        e = bar;
      }
      break;
    }
    case "Picker": {
      const options = arr<{ value: string; label: string }>(n, "options") ?? [];
      const value = str(n, "value");
      const off = n.props.disabled === true || !interact;
      if (str(n, "style") === "segmented") {
        e = el("div", "hm-segmented");
        e.setAttribute("role", "radiogroup");
        for (const o of options) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "hm-segment";
          b.textContent = o.label;
          b.disabled = off;
          b.setAttribute("aria-pressed", String(o.value === value));
          b.addEventListener("click", () => interact?.pick(n, o.value));
          e.append(b);
        }
      } else {
        const sel = document.createElement("select");
        sel.className = "hm-picker";
        if (str(n, "style") === "wheel") sel.size = Math.min(5, Math.max(2, options.length));
        for (const o of options) {
          const opt = document.createElement("option");
          opt.value = o.value; opt.textContent = o.label; opt.selected = o.value === value;
          sel.append(opt);
        }
        sel.disabled = off;
        sel.addEventListener("change", () => interact?.pick(n, sel.value));
        e = sel;
      }
      e.setAttribute("aria-label", str(n, "accessibilityLabel") ?? "");
      break;
    }
    case "DatePicker": {
      const d = document.createElement("input");
      const mode = str(n, "mode") ?? "datetime";
      d.type = mode === "time" ? "time" : mode === "date" ? "date" : "datetime-local";
      d.className = "hm-input";
      // A value may carry more than the mode shows ("2026-06-15T07:30" for a date); browser inputs take only their slice.
      const iso = str(n, "value") ?? "";
      d.value = mode === "date" ? iso.slice(0, 10) : mode === "time" ? (iso.includes("T") ? iso.split("T")[1]! : iso).slice(0, 5) : iso.slice(0, 16);
      d.disabled = n.props.disabled === true || !interact;
      d.setAttribute("aria-label", str(n, "accessibilityLabel") ?? "");
      d.addEventListener("change", () => interact?.pick(n, d.value));
      e = d;
      break;
    }
    case "TextField": {
      const t = document.createElement("input");
      const kb = str(n, "keyboard") ?? "text";
      t.type = kb === "pin" ? "password" : "text";
      if (kb !== "text") t.inputMode = "numeric";
      t.className = "hm-input";
      t.value = str(n, "value") ?? "";
      t.placeholder = str(n, "placeholder") ?? "";
      const ml = num(n, "maxLength");
      if (ml) t.maxLength = ml;
      t.disabled = n.props.disabled === true || !interact;
      t.setAttribute("aria-label", str(n, "accessibilityLabel") ?? "");
      // On commit only (blur / return): the card is redrawn after every interaction.
      t.addEventListener("change", () => interact?.type(n, t.value, false));
      t.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); interact?.type(n, t.value, true); } });
      e = t;
      break;
    }
    case "Progress": {
      const value = Math.min(1, Math.max(0, num(n, "value") ?? 0));
      const color = css(str(n, "color"), "var(--accent)"), track = css(str(n, "trackColor"), "var(--toggle-off)");
      const segments = arr<{ from: number; to: number; color: string }>(n, "segments") ?? [];
      const thick = num(n, "thickness");
      if (str(n, "kind") === "circular") {
        e = el("span", "hm-progress-ring");
        const w = thick ?? 6, r = 50 - w / 2;
        const svg = svgEl("svg", { viewBox: "0 0 100 100", "aria-hidden": "true" });
        svg.append(svgEl("circle", { cx: 50, cy: 50, r, fill: "none", stroke: track, "stroke-width": w }));
        for (const sg of segments) svg.append(svgEl("path", { d: arcPath(50, 50, r, sg.from * 360, sg.to * 360), fill: "none", stroke: css(sg.color), "stroke-width": w, opacity: 0.35 }));
        if (value > 0) svg.append(svgEl("path", { d: arcPath(50, 50, r, 0, value * 360), fill: "none", stroke: color, "stroke-width": w, "stroke-linecap": "round" }));
        e.append(svg);
      } else {
        e = el("span", "hm-progress");
        e.style.background = track;
        if (thick) e.style.height = `${thick}px`;
        for (const sg of segments) {
          const b = el("span", "hm-progress-seg");
          b.style.left = `${sg.from * 100}%`; b.style.width = `${Math.max(0, sg.to - sg.from) * 100}%`; b.style.background = css(sg.color);
          e.append(b);
        }
        const fill = el("span", "hm-progress-fill");
        fill.style.width = `${value * 100}%`; fill.style.background = color;
        e.append(fill);
      }
      e.setAttribute("role", "progressbar");
      e.setAttribute("aria-valuenow", String(value));
      break;
    }
    case "Path": {
      e = el("span", "hm-path");
      const svg = svgEl("svg", { viewBox: str(n, "viewBox") ?? "0 0 100 100", "aria-hidden": "true" });
      const p = svgEl("path", { d: str(n, "d") ?? "", fill: css(str(n, "fill"), "none"), stroke: css(str(n, "stroke"), "none") });
      const sw = num(n, "strokeWidth");
      if (sw !== undefined) p.setAttribute("stroke-width", String(sw));
      p.setAttribute("stroke-linecap", str(n, "lineCap") ?? "butt");
      p.setAttribute("stroke-linejoin", str(n, "lineJoin") ?? "miter");
      const dash = arr<number>(n, "dash");
      const ts = num(n, "trimStart"), te = num(n, "trimEnd");
      if (dash?.length) p.setAttribute("stroke-dasharray", dash.join(" "));
      else if (ts !== undefined || te !== undefined) {
        const a = ts ?? 0, b = te ?? 1;
        p.setAttribute("pathLength", "1");
        p.setAttribute("stroke-dasharray", `${Math.max(0, b - a)} 2`);
        p.setAttribute("stroke-dashoffset", String(-a));
      }
      const speed = num(n, "flowSpeed");
      const period = dash?.reduce((x, y) => x + y, 0) ?? 0;
      if (speed && period > 0 && typeof p.animate === "function") {
        p.animate([{ strokeDashoffset: "0" }, { strokeDashoffset: String(speed > 0 ? -period : period) }],
          { duration: (period / Math.abs(speed)) * 1000, iterations: Infinity });
      }
      svg.append(p);
      e.append(svg);
      break;
    }
    case "Chart": {
      e = el("span", "hm-chart");
      e.append(chart(n, interact));
      break;
    }
    case "Image": {
      e = el("span", "hm-image");
      e.setAttribute("role", "img");
      e.setAttribute("aria-label", str(n, "accessibilityLabel") ?? "");
      const ev = str(n, "frigateEvent");
      e.textContent = ev ? `Frigate ${str(n, "frigateMedia") ?? "thumbnail"}: ${ev.split("/").pop()}`
        : `${n.props.live === true ? "▶ Live: " : ""}${str(n, "entity") ?? str(n, "path")?.split("/").pop() ?? "image"}`;
      e.title = "Images are loaded by the host; the storybook shows a placeholder.";
      break;
    }
    case "RadarMap": {
      // The app draws Apple Maps + RainViewer; the storybook shows a labelled placeholder with the markers.
      e = el("span", "hm-radarmap");
      e.setAttribute("role", "img");
      e.setAttribute("aria-label", str(n, "accessibilityLabel") ?? "weather radar");
      const lat = num(n, "latitude"), lon = num(n, "longitude");
      const where = lat !== undefined && lon !== undefined ? `${lat.toFixed(2)}, ${lon.toFixed(2)}` : "home";
      const label = el("span", "hm-radarmap-label");
      label.textContent = `Radar · ${where} · zoom ${num(n, "zoom") ?? 7} · ${num(n, "frames") ?? 5} frames · ${str(n, "mapStyle") ?? "auto"}`;
      e.append(label);
      const markers = arr<{ label?: string; color?: string }>(n, "markers") ?? [];
      if (n.props.homeMarker === true) markers.unshift({ label: "Home" });
      for (const [i, m] of markers.entries()) {
        const dot = el("span", "hm-radarmap-marker");
        dot.style.setProperty("--bg", css(m.color, "var(--accent)"));
        dot.style.left = `${20 + ((i * 37) % 60)}%`; dot.style.top = `${30 + ((i * 23) % 45)}%`;
        dot.title = m.label ?? "";
        e.append(dot);
      }
      const ctl = [n.props.showPlayback === true && "⏯", n.props.showRecenter === true && "⌖", n.props.showRange === true && "◎", n.props.showScale === true && "⟷"].filter(Boolean).join(" ");
      if (ctl) { const c = el("span", "hm-radarmap-controls"); c.textContent = ctl; e.append(c); }
      e.title = "The app draws the radar map (Apple Maps + RainViewer); the storybook shows a placeholder.";
      break;
    }
    case "Modal": {
      if (n.props.presented !== true) { e = el("span", "hm-modal-closed"); return e; }
      e = el("div", "hm-modal");
      const sheet = el("div", "hm-modal-sheet hm-vstack");
      sheet.setAttribute("role", "dialog");
      const head = el("div", "hm-modal-head");
      const title = el("strong", "hm-text-headline");
      title.textContent = str(n, "title") ?? "";
      const close = document.createElement("button");
      close.type = "button"; close.className = "hm-button hm-button-plain"; close.textContent = "Close";
      close.disabled = !interact;
      close.addEventListener("click", () => interact?.dismiss(n));
      head.append(title, close);
      sheet.append(head);
      for (const c of n.children) sheet.append(node(c, "VStack", icons, interact));
      e.append(sheet);
      return e;
    }
    case "ChildCard": {
      e = el("div", "hm-childcard");
      fill(e, n, parent);
      e.textContent = `${str(n, "as") === "row" ? "Row" : "Card"} from config: ${str(n, "configPath") ?? "?"}`;
      // With overrides (config-template-card) show the config the app would render, templates applied.
      if (Array.isArray(n.props.overrides) && rendered) {
        try {
          const c = rendered.childCard(n);
          const pre = el("pre", "hm-childcard-config");
          const json = JSON.stringify(c.card, null, 1).replace(/\n\s*/g, " ");
          pre.textContent = (json.length > 700 ? `${json.slice(0, 700)}…` : json) + (c.dropped.length ? `\nrefused: ${c.dropped.join(", ")}` : "");
          e.append(pre);
        } catch (err) { e.append(` (${(err as Error).message})`); }
      }
      break;
    }
    default:
      e = el("span", "hm-unknown");
      e.textContent = n.type;
  }
  // Fixed order like the app: padding → background → opacity.
  const pad = num(n, "padding");
  if (pad !== undefined) e.style.padding = `${pad}px`;
  const bg = str(n, "background");
  if (bg && bg !== "none") { e.classList.add("hm-bg"); e.style.setProperty("--bg", css(bg)); }
  const bgo = num(n, "backgroundOpacity");
  if (bgo !== undefined) e.style.setProperty("--bg-opacity", String(bgo));
  const radius = num(n, "cornerRadius");
  if (radius !== undefined) e.style.borderRadius = `${radius}px`;
  const bw = num(n, "borderWidth");
  if (bw) e.style.border = `${bw}px solid ${css(str(n, "borderColor"), "var(--line)")}`;
  const w = num(n, "width"), ht = num(n, "height");
  if (w !== undefined) { e.style.width = `${w}px`; e.style.flex = "none"; }
  if (ht !== undefined) e.style.height = `${ht}px`;
  // A fixed frame centres the stack's content in it, like the app's .frame(width:height:) (alignment .center).
  if (ht !== undefined && e.classList.contains("hm-vstack")) e.style.justifyContent = "center";
  if (w !== undefined && e.classList.contains("hm-hstack")) e.style.justifyContent = "center";
  // A Pressable/Swipe wraps its content in a leading VStack that the frame then centres.
  if (w !== undefined && (n.type === "Pressable" || n.type === "Swipe")) e.style.alignItems = "center";
  if (n.props.fillWidth === true) {
    // In a ZStack (a grid) a layer stretches with justify-self; in stacks along or across the flex axis.
    if (parent === "ZStack") e.style.justifySelf = "stretch";
    else { e.style.alignSelf = parent === "HStack" ? "" : "stretch"; if (parent === "HStack") e.style.flex = "1 1 0"; }
  }
  if (n.props.fillHeight === true) {
    if (parent === "ZStack") e.style.alignSelf = "stretch";
    else { e.style.alignSelf = parent === "HStack" ? "stretch" : e.style.alignSelf; if (parent !== "HStack") e.style.flex = "1 1 0"; }
  }
  const ox = num(n, "offsetX") ?? 0, oy = num(n, "offsetY") ?? 0;
  if (ox || oy) e.style.transform = `translate(${ox}px, ${oy}px)`;
  const op = num(n, "opacity");
  if (op !== undefined) e.style.opacity = String(op);
  return e;
}

/** A plain SVG chart: one shared x/y scale, the marks per series, threshold rules; no axis labels. */
function chart(n: TreeNode, interact: Interact | undefined): SVGSVGElement {
  const W = 300, H = 120;
  const series = arr<{ name?: string; color?: string; kind?: string; x?: number[]; y: (number | null)[] }>(n, "series") ?? [];
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", role: "img", "aria-label": str(n, "accessibilityLabel") ?? "chart" });
  const xsOf = (s: (typeof series)[number]) => s.y.map((_, i) => s.x?.[i] ?? i);
  const allX = series.flatMap(xsOf), allY = series.flatMap((s) => s.y.filter((v): v is number => v !== null));
  if (!allX.length || !allY.length) return svg;
  const x0 = Math.min(...allX), x1 = Math.max(...allX);
  // Like the app: only bars grow from 0, so only they pull 0 into a data-driven y range.
  const bars = series.some((s) => (s.kind ?? str(n, "kind") ?? "line") === "bar");
  const y0 = num(n, "yMin") ?? Math.min(bars ? 0 : Infinity, ...allY), y1 = num(n, "yMax") ?? Math.max(...allY);
  const sx = (x: number) => (x1 === x0 ? W / 2 : ((x - x0) / (x1 - x0)) * W);
  const sy = (y: number) => (y1 === y0 ? H / 2 : H - ((y - y0) / (y1 - y0)) * H);
  const lw = num(n, "lineWidth") ?? 2;
  series.forEach((s, si) => {
    const kind = s.kind ?? str(n, "kind") ?? "line";
    const color = css(s.color ?? PALETTE[si % PALETTE.length]);
    const xs = xsOf(s);
    const pts: (Point | null)[] = s.y.map((v, i) => (v === null ? null : [sx(xs[i]!), sy(v)]));
    const stroke = { fill: "none", stroke: color, "stroke-width": lw, "vector-effect": "non-scaling-stroke" };
    if (kind === "bar" || kind === "heatStrip") {
      const bw = Math.max(1, W / Math.max(1, s.y.length) - (kind === "bar" ? 1 : 0));
      s.y.forEach((v, i) => {
        if (v === null) return;
        const x = sx(xs[i]!) - (s.y.length > 1 ? bw / 2 : 0);
        if (kind === "bar") svg.append(svgEl("rect", { x, y: Math.min(sy(v), sy(Math.max(y0, 0))), width: bw, height: Math.abs(sy(Math.max(y0, 0)) - sy(v)), fill: color }));
        else svg.append(svgEl("rect", { x, y: 0, width: bw, height: H, fill: color, opacity: y1 === y0 ? 1 : 0.15 + 0.85 * ((v - y0) / (y1 - y0)) }));
      });
    } else if (kind === "scatter") {
      for (const p of pts) if (p) svg.append(svgEl("circle", { cx: p[0], cy: p[1], r: 2, fill: color }));
    } else if (kind === "step") {
      const stepped: (Point | null)[] = [];
      pts.forEach((p, i) => { const prev = pts[i - 1]; if (p && prev) stepped.push([p[0], prev[1]]); stepped.push(p); });
      svg.append(svgEl("path", { d: polylinePath(stepped), ...stroke }));
    } else {
      const d = polylinePath(pts, { smooth: n.props.smooth === true });
      if (kind === "area") {
        const valid = pts.filter((p): p is Point => p !== null);
        if (valid.length) svg.append(svgEl("path", { d: `${d}L${valid[valid.length - 1]![0]} ${H}L${valid[0]![0]} ${H}Z`, fill: color, opacity: 0.2 }));
      }
      svg.append(svgEl("path", { d, ...stroke }));
    }
  });
  for (const t of arr<{ value: number; color?: string }>(n, "thresholds") ?? []) {
    svg.append(svgEl("line", { x1: 0, x2: W, y1: sy(t.value), y2: sy(t.value), stroke: css(t.color, "var(--secondary)"), "stroke-dasharray": "4 3", "vector-effect": "non-scaling-stroke" }));
  }
  if (has(n, "onSelect") && interact && series[0]) {
    svg.addEventListener("click", (ev) => {
      const box = svg.getBoundingClientRect();
      const x = ((ev.clientX - box.left) / (box.width || 1)) * W;
      const xs = xsOf(series[0]!);
      let best = 0;
      xs.forEach((v, i) => { if (Math.abs(sx(v) - x) < Math.abs(sx(xs[best]!) - x)) best = i; });
      interact.select(n, 0, best);
    });
  }
  return svg;
}
