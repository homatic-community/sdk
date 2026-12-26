import { describe, expect, it } from "vitest";
import { createElement } from "react";
import {
  Chart, ChildCard, DatePicker, Image, Modal, Path, Picker, Pressable, Progress, RadarMap, ScrollView, Slider, Swipe, Text, TextField, VStack, ZStack,
  arcPath, forceLayout, polylinePath, ringSegments, sankeyLayout,
} from "@homatic/sdk";
import { PLANNED_PRIMITIVES, PRIMITIVES } from "@homatic/sdk/internal";
import { useRequest, type JSONValue } from "@homatic/sdk";
import { SchemaError, checkProps, render } from "@homatic/testing";
import { childCardConfig, childRowConfig, isColor, resolveConfigPath } from "../packages/testing/src/tree.ts";

const gen = "../scripts/gen-schemas.mjs";

describe("0.2 primitives", () => {
  it("render with valid props", async () => {
    function All() {
      return (
        <ScrollView axis="vertical" maxHeight={300}>
          <ZStack align="bottomTrailing" width={100} height={100}>
            <Progress kind="circular" value={0.4} color="#ff8800" segments={[{ from: 0, to: 0.5, color: "success" }]} />
            <Text size={40} monospacedDigit alignment="center" color="#112233cc" offsetX={-4}>21</Text>
          </ZStack>
          <Pressable onPress={() => {}} onTapLocation={() => {}} borderColor="accent" borderWidth={1}>
            <Image entity="camera.door" contentMode="fill" />
          </Pressable>
          <Swipe onSwipe={() => {}}><Text>pad</Text></Swipe>
          <Slider value={30} min={0} max={100} step={1} trackStyle="gradient" gradient={["#ff0000", "accent"]} onChange={() => {}} onEnd={() => {}} />
          <Picker value="a" style="segmented" options={[{ value: "a", label: "A" }, { value: "b", label: "B", icon: "mdi:b" }]} onChange={() => {}} />
          <DatePicker mode="time" value="07:30" onChange={() => {}} />
          <TextField keyboard="pin" maxLength={6} onSubmit={() => {}} />
          <Path d="M0 0L10 10A5 5 0 0 1 20 20Z" viewBox="0 0 20 20" stroke="accent" fill="none" dash={[4, 2]} flowSpeed={10} />
          <Chart kind="line" series={[{ name: "t", y: [1, null, 3], x: [0, 1, 2] }]} thresholds={[{ value: 2, color: "warning" }]} onSelect={() => {}} />
          <Modal presented={false} title="Edit" onDismiss={() => {}}><Text>x</Text></Modal>
          <ChildCard configPath="cards[2]" />
          <VStack background="#00000080" backgroundOpacity={1} fillWidth><Text>bg</Text></VStack>
        </ScrollView>
      );
    }
    const r = await render(All);
    expect(r.findAll("Chart")).toHaveLength(1);
    expect(r.find("Chart").props.series).toEqual([{ name: "t", y: [1, null, 3], x: [0, 1, 2] }]);
  });

  it("PLANNED_PRIMITIVES is empty and every primitive is exported", async () => {
    expect(Object.keys(PLANNED_PRIMITIVES)).toEqual([]);
    const sdk = await import("@homatic/sdk") as Record<string, unknown>;
    for (const name of Object.keys(PRIMITIVES)) expect(sdk[name]).toBe(name);
  });

  it("validates colour props: tokens, extras, #rrggbb[aa]", () => {
    expect(isColor("accent")).toBe(true);
    expect(isColor("#A0b1C2")).toBe(true);
    expect(isColor("#a0b1c2ff")).toBe(true);
    for (const bad of ["#abc", "#abcdefg", "red", "rgb(0,0,0)", "none", ""]) expect(isColor(bad)).toBe(false);
    expect(checkProps("VStack", { background: "none" })).toBeUndefined();
    expect(checkProps("Text", { color: "none" })).toMatch(/Text.color: none is not a colour/);
    expect(checkProps("Text", { color: 3 })).toMatch(/wrong type/);
    expect(checkProps("Path", { fill: "none", stroke: "#123456" })).toBeUndefined();
  });

  it("validates data props against their shape", () => {
    expect(checkProps("Picker", { options: [{ value: "a" }] })).toMatch(/Picker.options\[0\]: missing label/);
    expect(checkProps("Picker", { options: [{ value: "a", label: "A", extra: 1 }] })).toMatch(/unknown key extra/);
    expect(checkProps("Picker", { options: Array.from({ length: 51 }, (_, i) => ({ value: `${i}`, label: "x" })) })).toMatch(/more than 50 items/);
    expect(checkProps("Chart", { series: [{ y: [1, "2"] }] })).toMatch(/Chart.series\[0\].y\[1\]: wrong type/);
    expect(checkProps("Chart", { series: [{ y: [1], x: [null] }] })).toMatch(/x\[0\]: wrong type/);
    expect(checkProps("Chart", { series: [{ y: [1], color: "pink" }] })).toMatch(/pink is not a colour/);
    expect(checkProps("Chart", { series: [{ y: [1], kind: "pie" }] })).toMatch(/pie not allowed/);
    expect(checkProps("Progress", { segments: [{ from: 0, to: 2, color: "error" }] })).toMatch(/2 out of range/);
    expect(checkProps("Slider", { gradient: "accent" })).toMatch(/wrong type/);
  });

  it("caps Chart at 2000 points in total and data props by their own maxBytes", () => {
    const y = (n: number) => Array.from({ length: n }, (_, i) => i % 10);
    expect(checkProps("Chart", { series: [{ y: y(1000) }, { y: y(1000) }] })).toBeUndefined();
    expect(checkProps("Chart", { series: [{ y: y(1000) }, { y: y(1001) }] })).toMatch(/2001 y values in total, over 2000/);
    expect(checkProps("Chart", { series: Array.from({ length: 9 }, () => ({ y: [1] })) })).toMatch(/more than 8 items/);
    const x = Array.from({ length: 2000 }, (_, i) => 1765000000000 + i * 60000);
    expect(checkProps("Chart", { series: [{ x, y: x.map(() => 21.349999999999998) }] })).toBeUndefined();
    const big = [{ x: x.map(() => -1.2345678901234567e+300), y: x.map(() => -1.2345678901234567e-300) }];
    expect(checkProps("Chart", { series: big })).toMatch(/bytes, over 98304/);
  });

  it("data props don't count toward maxPropBytes, the others do", () => {
    // ~6 KB of path data is fine: it has its own 8 KB cap.
    const d = "M0 0" + "L10 10".repeat(1000);
    expect(checkProps("Path", { d })).toBeUndefined();
    expect(checkProps("Path", { d: d + "L1 1".repeat(1000) })).toMatch(/Path.d: (longer than 8192|\d+ bytes)/);
    expect(checkProps("Path", { d: "M0 0<script>" })).toMatch(/Path.d: doesn't match the pattern/);
    // Plain props are still capped together.
    const long = "x".repeat(1000);
    expect(checkProps("TextField", { value: long, placeholder: "y".repeat(200), accessibilityLabel: "z".repeat(200) })).toBeUndefined();
    expect(checkProps("TextField", { value: "é".repeat(1000), placeholder: "y".repeat(200), accessibilityLabel: "z".repeat(200) })).toMatch(/props over 2048 bytes/);
  });

  it("checks string patterns (DatePicker values, Image paths, viewBox)", () => {
    for (const v of ["07:30", "2026-12-17", "2026-12-17T07:30", "2026-12-17T07:30:15", ""]) expect(checkProps("DatePicker", { value: v })).toBeUndefined();
    expect(checkProps("DatePicker", { value: "7.30" })).toMatch(/pattern/);
    expect(checkProps("Image", { path: "/local/floor.png" })).toBeUndefined();
    for (const p of ["/api/camera_proxy/camera.x", "https://x/y.png", "/local/../secret", "/local/a/..", "/local/%2e%2e/x"]) {
      expect(checkProps("Image", { path: p }), p).toMatch(/pattern/);
    }
    expect(checkProps("Path", { viewBox: "0 0 24 24" })).toBeUndefined();
    expect(checkProps("Path", { viewBox: "0 0 24" })).toMatch(/pattern/);
  });

  it("Image live and Frigate events; RadarMap props", () => {
    expect(checkProps("Image", { entity: "camera.door", live: true })).toBeUndefined();
    expect(checkProps("Image", { frigateEvent: "frigate/1734950000.123-abc12", frigateMedia: "clip" })).toBeUndefined();
    for (const bad of ["1734950000.123-abc12", "a/b/c", "../x", "frigate/ab cd", "frigate/"]) expect(checkProps("Image", { frigateEvent: bad }), bad).toMatch(/pattern/);
    expect(checkProps("Image", { frigateMedia: "gif" })).toMatch(/frigateMedia/);
    expect(checkProps("RadarMap", { latitude: 47.5, longitude: 19.04, zoom: 7, colorScheme: "universalBlue", frames: 13, markers: [{ latitude: 47.5, longitude: 19, icon: "mdi:home", color: "accent" }] })).toBeUndefined();
    expect(checkProps("RadarMap", { latitude: 91 })).toMatch(/out of range/);
    expect(checkProps("RadarMap", { frames: 14 })).toMatch(/out of range/);
    expect(checkProps("RadarMap", { markers: [{ latitude: 1 }] })).toBeDefined();
  });

  it("the mock enforces weatherRadar and returned Frigate events, like the app", async () => {
    const Radar = () => <RadarMap homeMarker height={200} />;
    await expect(render(Radar, { manifest: { permissions: {} } })).rejects.toThrow(/weatherRadar/);
    await (await render(Radar, { manifest: { permissions: { weatherRadar: true } } })).settle();
    function Events({ id }: { id?: string }) {
      const r = useRequest<{ id: string }[]>("frigate", { type: "frigate/events/get", instance_id: "frigate", cameras: ["door"] });
      const shown = id ?? r.data?.[0]?.id;
      return <VStack>{shown ? <Image frigateEvent={`frigate/${shown}`} /> : <Text>…</Text>}</VStack>;
    }
    const integrations = { frigate: { ws: () => [{ id: "1.0-a", camera: "door" }] } };
    const perms = { manifest: { permissions: { integrations: ["frigate"] } }, integrations };
    const ok = await render(Events, perms);
    await ok.settle();
    expect(ok.find("Image").props.frigateEvent).toBe("frigate/1.0-a");
    await expect((async () => { const r = await render(() => <Events id="2.0-b" />, perms); await r.settle(); })()).rejects.toThrow(/not returned/);
  });

  it("ChildCard takes only a path into the plugin's own config", async () => {
    for (const ok of ["card", "cards[2]", "sections[0].cards[11]", "a_b.c"]) expect(checkProps("ChildCard", { configPath: ok }), ok).toBeUndefined();
    for (const bad of ["", "cards[-1]", "cards[1000]", "../x", "cards.2", "$.cards", "cards[0]['type']", "a..b", "[0]"]) {
      expect(checkProps("ChildCard", { configPath: bad }), bad).toMatch(/pattern|longer/);
    }
    // A card object is not a valid prop: plugins can't build cards.
    function Built() { return createElement("ChildCard", { configPath: "card", card: { type: "tile", entity: "lock.front" } }); }
    await expect(render(Built)).rejects.toBeInstanceOf(SchemaError);
    const config = { type: "custom:x", card: { type: "tile" }, cards: [{ type: "a" }, "str", { entity: "x" }], deep: { cards: [{ type: "b" }] } };
    expect(childCardConfig(config, "cards[0]")).toEqual({ type: "a" });
    expect(childCardConfig(config, "deep.cards[0]")).toEqual({ type: "b" });
    expect(childCardConfig(config, "cards[1]")).toBeUndefined();
    expect(childCardConfig(config, "cards[2]")).toBeUndefined();
    expect(childCardConfig(config, "cards[9]")).toBeUndefined();
    expect(childCardConfig(config, "card.type")).toBeUndefined();
    expect(resolveConfigPath(config, "constructor")).toBeUndefined();
    expect(resolveConfigPath(config, "__proto__")).toBeUndefined();
    expect(resolveConfigPath(config, "type")).toBe("custom:x");
  });

  it("configPath quotes keys that aren't identifiers (0.2.1)", () => {
    for (const ok of ['states["Not home"]', '["title-card"]', '["title-card"].cards[0]', 'states["on"].card']) expect(checkProps("ChildCard", { configPath: ok }), ok).toBeUndefined();
    for (const bad of ['states[""]', 'states["a\\"b"]', "states['x']", 'states["x"', '["__proto__"]x']) expect(checkProps("ChildCard", { configPath: bad }), bad).toMatch(/pattern/);
    const config = { states: { "Not home": { type: "markdown" }, "2": { type: "x" } }, "title-card": { type: "tile" } };
    expect(childCardConfig(config, 'states["Not home"]')).toEqual({ type: "markdown" });
    expect(childCardConfig(config, 'states["2"]')).toEqual({ type: "x" });
    expect(childCardConfig(config, '["title-card"]')).toEqual({ type: "tile" });
    expect(resolveConfigPath(config, '["__proto__"]')).toBeUndefined();
  });

  it("ChildCard as=row shows an entities row from the config (0.2.1)", async () => {
    const config: Record<string, JSONValue> = { entities: ["light.a", { entity: "light.b", name: "B" }, { type: "divider" }, { name: "nothing" }, "not an id"] };
    function C({ i }: { i: number }) { return createElement("ChildCard", { configPath: `entities[${i}]`, as: "row" }); }
    const row = async (i: number) => { const r = await render(() => createElement(C, { i }), { config }); return r.childCard(r.find("ChildCard")); };
    expect(await row(0)).toEqual({ path: "entities[0]", card: { entity: "light.a" }, text: "[row light.a]", dropped: [] });
    expect((await row(1)).card).toEqual({ entity: "light.b", name: "B" });
    expect((await row(2)).text).toBe("[row divider]");
    await expect(row(3)).rejects.toThrow(/not an entities row/);
    await expect(row(4)).rejects.toThrow(/not an entities row/);
    expect(childRowConfig(config, "entities[0]")).toBe("light.a");
    expect(checkProps("ChildCard", { configPath: "x", as: "grid" })).toMatch(/grid/);
  });

  it("Modal, Pressable and Swipe take nodes; leaf primitives take no children", async () => {
    function Loose() { return createElement("Pressable", {}, "text"); }
    await expect(render(Loose)).rejects.toThrow(/text outside Text\/Button/);
    function Leaf() { return createElement("Slider", {}, createElement("Text", {}, "x")); }
    await expect(render(Leaf)).rejects.toThrow(/Slider takes no children/);
  });
});

/**
 * The app validates against the generated JSON schema, not the TS spec. This is a tiny walker over that JSON
 * (the same subset the app's PrimitiveSchema reads: `x-kind`, `$ref`, `anyOf`, closed objects, bounded arrays,
 * `x-maxBytes`, `x-total`), compared with `checkProps` on good and bad samples.
 */
describe("primitives.schema.json", () => {
  type S = Record<string, any>;
  async function schema(): Promise<S> { return (await import(gen as string)).primitivesSchema(); }
  function valid(root: S, s: S, v: unknown): boolean {
    if (s.$ref) return valid(root, root.$defs[s.$ref.split("/").pop()], v);
    if (s.anyOf) return s.anyOf.some((x: S) => valid(root, x, v));
    const types = [s.type].flat().filter(Boolean);
    const typeOf = v === null ? "null" : Array.isArray(v) ? "array" : typeof v;
    if (types.length && !types.includes(typeOf)) return false;
    if (s.enum && !s.enum.includes(v)) return false;
    if (typeof v === "number" && (!Number.isFinite(v) || (s.minimum !== undefined && v < s.minimum) || (s.maximum !== undefined && v > s.maximum))) return false;
    if (typeof v === "string" && ((s.maxLength !== undefined && v.length > s.maxLength) || (s.pattern && !new RegExp(s.pattern).test(v)))) return false;
    if (Array.isArray(v)) return (s.maxItems === undefined || v.length <= s.maxItems) && v.every((x) => valid(root, s.items ?? {}, x));
    if (typeOf === "object" && s.properties) {
      const o = v as S;
      if (s.additionalProperties === false && Object.keys(o).some((k) => !s.properties[k])) return false;
      if ((s.required ?? []).some((k: string) => !(k in o))) return false;
      return Object.entries(o).every(([k, x]) => valid(root, s.properties[k], x));
    }
    return true;
  }
  function count(v: unknown, key: string): number {
    if (Array.isArray(v)) return v.reduce((n: number, x) => n + count(x, key), 0);
    if (typeof v !== "object" || v === null) return 0;
    return Object.entries(v).reduce((n, [k, x]) => n + (k === key && Array.isArray(x) ? x.length : count(x, key)), 0);
  }
  function check(root: S, type: string, props: S): boolean {
    const def = root.primitives[type];
    return Object.entries(props).every(([k, v]) => {
      const p = def.properties[k];
      if (!p) return false;
      if (p["x-kind"] === "data") {
        if (new TextEncoder().encode(JSON.stringify(v)).length > p["x-maxBytes"]) return false;
        if (p["x-total"] && count(v, p["x-total"].key) > p["x-total"].max) return false;
      }
      return valid(root, p, v);
    });
  }

  it("agrees with checkProps on the new kinds", async () => {
    const root = await schema();
    expect(root.protocol).toBe(1);
    expect(root.primitives.Text.properties.color["x-kind"]).toBe("color");
    expect(root.primitives.Chart.properties.series["x-total"]).toEqual({ key: "y", max: 2000 });
    const samples: [string, S][] = [
      ["Text", { color: "accent" }], ["Text", { color: "#ffffff" }], ["Text", { color: "#fff" }], ["Text", { color: "none" }],
      ["VStack", { background: "none" }], ["VStack", { background: "#12345678", borderColor: "error", borderWidth: 2 }],
      ["Chart", { series: [{ y: [1, null], name: "a", color: "#000000" }] }], ["Chart", { series: [{ y: ["1"] }] }],
      ["Chart", { series: [{ y: Array(1500).fill(1) }, { y: Array(600).fill(1) }] }], ["Chart", { series: [{ x: [1] }] }],
      ["Picker", { options: [{ value: "a", label: "A" }] }], ["Picker", { options: [{ value: "a", label: "A", z: 1 }] }],
      ["Progress", { segments: [{ from: 0, to: 1, color: "on" }] }], ["Progress", { segments: [{ from: 0, to: 1, color: "blue" }] }],
      ["Path", { d: "M0 0Z", dash: [1, 2] }], ["Path", { d: "M0 0;" }], ["Path", { dash: [-1] }],
      ["ChildCard", { configPath: "cards[1]" }], ["ChildCard", { configPath: "cards[x]" }],
      ["DatePicker", { value: "12:00" }], ["DatePicker", { value: "noon" }],
      ["Slider", { gradient: ["accent", "#ff0000"] }], ["Slider", { gradient: Array(9).fill("accent") }],
    ];
    for (const [type, props] of samples) {
      expect(check(root, type, props), `${type} ${JSON.stringify(props).slice(0, 80)}`).toBe(checkProps(type, props) === undefined);
    }
  });
});

describe("shapes", () => {
  it("arcPath full circles are two exact half arcs at any start angle and centre", () => {
    const d = arcPath(10, 20, 5, 90, 450);
    expect(d).toBe("M15 20A5 5 0 1 1 5 20A5 5 0 1 1 15 20Z");
    expect(arcPath(10, 20, 5, 90, 450, { inner: 3 })).toBe("M15 20A5 5 0 1 1 5 20A5 5 0 1 1 15 20Z M13 20A3 3 0 1 0 7 20A3 3 0 1 0 13 20Z");
  });

  it("arcPath draws arcs, sectors and full rings", () => {
    expect(arcPath(50, 50, 40, 0, 90)).toBe("M50 10A40 40 0 0 1 90 50");
    expect(arcPath(50, 50, 40, 0, 270)).toMatch(/A40 40 0 1 1 /);
    expect(arcPath(50, 50, 40, 0, 90, { inner: 30 })).toBe("M50 10A40 40 0 0 1 90 50L80 50A30 30 0 0 0 50 20Z");
    expect(arcPath(50, 50, 40, 0, 360)).toMatch(/Z$/);
    expect(arcPath(50, 50, 40, 90, 90)).toBe("");
  });

  it("ringSegments splits proportionally with gaps", () => {
    const s = ringSegments([1, 0, 3], { cx: 0, cy: 0, r: 10, gap: 4 });
    expect(s.map((x) => x.index)).toEqual([0, 2]);
    expect(s[0]!.endDeg - s[0]!.startDeg).toBeCloseTo((360 - 8) / 4);
    expect(s[1]!.startDeg).toBeCloseTo(s[0]!.endDeg + 4);
    const gauge = ringSegments([1, 1], { cx: 0, cy: 0, r: 10, start: -120, sweep: 240 });
    expect(gauge[1]!.endDeg).toBeCloseTo(120);
    expect(ringSegments([0, -1], { cx: 0, cy: 0, r: 10 })).toEqual([]);
  });

  it("polylinePath handles gaps and smoothing", () => {
    expect(polylinePath([[0, 0], [1, 1], null, [2, 2], [3, 3.333]])).toBe("M0 0L1 1M2 2L3 3.33");
    expect(polylinePath([[0, 0], [1, 1]], { close: true })).toBe("M0 0L1 1Z");
    expect(polylinePath([[0, 0], [1, 1], [2, 0]], { smooth: true })).toMatch(/^M0 0C.*C.* 2 0$/);
    expect(polylinePath([])).toBe("");
  });

  it("sankeyLayout lays out layers and conserves flow", () => {
    const { nodes, links } = sankeyLayout({
      nodes: [{ id: "solar" }, { id: "grid" }, { id: "home" }, { id: "car" }, { id: "battery" }],
      links: [
        { source: "solar", target: "home", value: 3 }, { source: "grid", target: "home", value: 1 },
        { source: "home", target: "car", value: 2 }, { source: "solar", target: "battery", value: 1 },
        { source: "car", target: "solar", value: 1 }, // a cycle: dropped
      ],
    }, { width: 300, height: 100, nodeWidth: 10, nodePadding: 5 });
    const by = Object.fromEntries(nodes.map((n) => [n.id, n]));
    expect([by.solar!.layer, by.grid!.layer, by.home!.layer, by.car!.layer]).toEqual([0, 0, 1, 2]);
    expect(by.home!.value).toBe(4);
    expect(by.car!.x1).toBe(300);
    expect(links).toHaveLength(4);
    for (const n of nodes) { expect(n.y0).toBeGreaterThanOrEqual(0); expect(n.y1).toBeLessThanOrEqual(100 + 1e-9); }
    // Link widths into a node add up to its height.
    const into = links.filter((l) => l.target === "home").reduce((a, l) => a + l.width, 0);
    expect(into).toBeCloseTo(by.home!.y1 - by.home!.y0);
    expect(links[0]!.d).toMatch(/^M.*C.*L.*C.*Z$/);
    expect(checkProps("Path", { d: links[0]!.d })).toBeUndefined();
  });

  it("forceLayout is deterministic, bounded and pulls linked nodes together", () => {
    const nodes = Array.from({ length: 12 }, (_, i) => ({ id: `n${i}` }));
    const links = [{ source: "n0", target: "n1" }, { source: "n1", target: "n2" }, { source: "n0", target: "n3" }];
    const a = forceLayout({ nodes, links }, { width: 200, height: 100 });
    expect(forceLayout({ nodes, links }, { width: 200, height: 100 })).toEqual(a);
    for (const p of a) { expect(p.x).toBeGreaterThanOrEqual(10); expect(p.x).toBeLessThanOrEqual(190); expect(p.y).toBeLessThanOrEqual(90); }
    const dist = (i: number, j: number) => Math.hypot(a[i]!.x - a[j]!.x, a[i]!.y - a[j]!.y);
    const avg = a.reduce((s, _, i) => s + (i ? dist(0, i) : 0), 0) / 11;
    expect(dist(0, 1)).toBeLessThan(avg);
    const pinned = forceLayout({ nodes: [{ id: "c", fixed: { x: 100, y: 50 } }, { id: "d" }], links: [] }, { width: 200, height: 100 });
    expect(pinned[0]).toEqual({ id: "c", x: 100, y: 50 });
    expect(forceLayout({ nodes: [], links: [] }, { width: 1, height: 1 })).toEqual([]);
  });

  it("forceLayout fills the frame without piling a big tree onto the border", () => {
    const nodes = Array.from({ length: 120 }, (_, i) => ({ id: `n${i}` }));
    const links = nodes.slice(1).map((v, i) => ({ source: `n${i < 7 ? 0 : 1 + ((i * 7) % 12)}`, target: v.id }));
    const onBorder = (ps: { x: number; y: number }[]) => ps.filter((p) => p.x <= 10.5 || p.x >= 319.5 || p.y <= 10.5 || p.y >= 289.5).length;
    const free = forceLayout({ nodes, links }, { width: 330, height: 300 });
    expect(onBorder(free)).toBeLessThan(12);
    const span = (k: "x" | "y") => Math.max(...free.map((p) => p[k])) - Math.min(...free.map((p) => p[k]));
    expect(span("x") >= 309 || span("y") >= 279).toBe(true);
    const pinned = forceLayout({ nodes: [{ id: "n0", fixed: { x: 165, y: 150 } }, ...nodes.slice(1)], links }, { width: 330, height: 300 });
    expect(pinned[0]).toEqual({ id: "n0", x: 165, y: 150 });
    expect(onBorder(pinned)).toBeLessThan(12);
    for (const p of pinned) { expect(p.x).toBeGreaterThanOrEqual(10); expect(p.y).toBeLessThanOrEqual(290); }
  });
});
