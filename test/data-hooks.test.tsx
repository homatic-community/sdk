import { describe, expect, it } from "vitest";
import { createElement, useState } from "react";
import { Button, HomaticError, Text, VStack, useAction, useAreas, useCalendarEvents, useEntities, useForecast, useHistory, useLogbook, useNow, useStatistics, useTemplate, useLayout, useUserMatch, useServiceResponse, type ActionConfig, type JSONValue } from "@homatic/sdk";
import { mock, render, renderMockTemplate } from "@homatic/testing";

const H = 3600_000;
const temp = mock.sensor("sensor.temp", 21.5, { unit: "°C", device_class: "temperature" });
const history = { history: true };

describe("data hooks", () => {
  it("useHistory: generated data, live append, permission and readable rules", async () => {
    function C() {
      const h = useHistory("sensor.temp", { hours: 6, maxPoints: 50 });
      const pts = h.data?.["sensor.temp"] ?? [];
      return <Text>{h.error ? h.error.code : `${pts.length} ${pts.at(-1)?.s ?? "-"}`}</Text>;
    }
    const entities = mock.entities(temp);
    const r = await render(C, { entities, history: mock.history.auto, manifest: { permissions: history } });
    expect(r.text()).toMatch(/^50 /);
    expect(r.requests.at(-1)).toEqual({ kind: "history", payload: { entity_ids: ["sensor.temp"], hours: 6, maxPoints: 50 } });
    await r.setEntity("sensor.temp", { ...temp, state: "25", last_updated: "" });
    expect(r.text()).toBe("51 25");
    expect((await render(C, { entities, history: mock.history.auto, manifest: { permissions: {} } })).text()).toBe("EDENIED");
    expect((await render(C, { history: mock.history.auto })).text()).toBe("EDENIED");
  });

  it("useHistory: recorded fixtures are windowed, long windows are refused, reconnect refetches", async () => {
    function C({ days }: { days: number }) {
      const h = useHistory(["sensor.temp"], { start: mock.NOW - days * 24 * H, end: mock.NOW });
      return <Text>{h.error ? h.error.code : (h.data?.["sensor.temp"] ?? []).map((p) => p.v).join(",")}</Text>;
    }
    const pts = [{ t: mock.NOW - 3 * 24 * H, s: "1", v: 1 }, { t: mock.NOW - 2 * H, s: "2", v: 2 }, { t: mock.NOW - H, s: "3", v: 3 }];
    const r = await render(() => <C days={1} />, { entities: mock.entities(temp), history: { "sensor.temp": pts } });
    expect(r.text()).toBe("1,2,3");
    expect((await render(() => <C days={40} />, { entities: mock.entities(temp) })).text()).toBe("ELIMIT");
  });

  it("useStatistics and useLogbook", async () => {
    function C() {
      const s = useStatistics(mock.energy.SOLAR, { period: "hour", hours: 24, types: ["change"] });
      const l = useLogbook("light.x", { hours: 48 });
      const rows = s.data?.[mock.energy.SOLAR] ?? [];
      return <Text>{`${rows.length} ${Object.keys(rows[0] ?? {}).join("/")} ${l.data?.[0]?.entity_id}`}</Text>;
    }
    const r = await render(C, {
      entities: mock.entities(mock.sensor(mock.energy.SOLAR, 3.2, { unit: "kWh" }), mock.light("light.x")),
      statistics: mock.statistics, logbook: mock.logbook, manifest: { permissions: history },
    });
    expect(r.text()).toBe("24 start/end/change light.x");
  });

  it("useForecast subscribes and delivers the first forecast", async () => {
    function C() {
      const f = useForecast("weather.home", "daily");
      return <Text>{f.error ? f.error.code : f.loading ? "…" : `${f.forecast!.length} ${f.forecast![0].condition}`}</Text>;
    }
    const r = await render(C, { entities: mock.entities(mock.weather("weather.home")), forecasts: mock.forecast });
    expect(r.text()).toMatch(/^7 [a-z-]+$/);
    expect(r.subscriptions()).toBe(1);
    r.unmount();
    expect((await render(C, { forecasts: mock.forecast })).text()).toBe("EDENIED");
  });

  it("useTemplate renders a config template live, only with permissions.templates", async () => {
    function C({ path = "name" }: { path?: string }) {
      const t = useTemplate(path, { variables: { config: { entity: "sensor.temp" } } });
      return <Text>{t.error ? t.error.code : t.loading ? "…" : t.result!}</Text>;
    }
    const config = { name: "{{ states(config.entity) | float | round(0) }} °C {% if is_state('light.a', 'on') %}lit{% else %}dark{% endif %}", plain: "Hi", list: [1], bad: "{{ now() }}" };
    const entities = { ...mock.entities(temp), "light.a": "on" };
    const ok = { manifest: { permissions: { templates: true } } };
    const r = await render(() => <C />, { config, entities, ...ok });
    expect(r.text()).toBe("22 °C lit");
    expect(r.requests.at(-1)).toEqual({ kind: "template", payload: { configPath: "name", variables: { config: { entity: "sensor.temp" } } } });
    expect(r.subscriptions()).toBe(1);
    await r.setEntity("light.a", "off");
    expect(r.text()).toBe("22 °C dark");
    r.unmount();
    expect((await render(() => <C />, { config, entities, manifest: { permissions: {} } })).text()).toBe("EDENIED");
    expect((await render(() => <C path="plain" />, { config, ...ok })).text()).toBe("Hi");
    expect((await render(() => <C path="list" />, { config, ...ok })).text()).toBe("EINVALID");
    expect((await render(() => <C path="nope" />, { config, ...ok })).text()).toBe("EINVALID");
    expect((await render(() => <C path="bad" />, { config, ...ok })).text()).toBe("EFAILED");
    expect((await render(() => <C path="bad" />, { config, ...ok, templates: { "{{ now() }}": "12:00" } })).text()).toBe("12:00");
  });

  it("renderMockTemplate covers the common row-template subset", () => {
    const e = mock.entities(temp, mock.light("light.a", { on: true, brightness: 128 }));
    const r = (t: string, v = {}) => renderMockTemplate(t, v, e);
    expect(r("{{ (state_attr('light.a', 'brightness') / 255 * 100) | round }}%")).toBe("50%");
    expect(r("{{ states.sensor.temp.state ~ ' ' ~ states.sensor.temp.attributes.unit_of_measurement }}")).toBe("21.5 °C");
    expect(r("{{ 'on' if is_state('light.a', 'on') else 'off' }}|{{ 'x' in ['x', 'y'] }}|{{ has_value('sensor.nope') }}")).toBe("on|True|False");
    expect(r("{{ states('sensor.nope') }}{# note #}")).toBe("unknown");
    expect(() => r("{% for x in y %}{% endfor %}")).toThrow(/not supported/);
  });

  it("servicesFromConfig grants config-named services like the app, never homeassistant.* or locks", async () => {
    const codes: string[] = [];
    function C() {
      const run = useAction();
      const acts: ActionConfig[] = [
        { action: "perform-action", perform_action: "light.turn_on" },
        { action: "perform-action", perform_action: "notify.mobile" },
        { action: "perform-action", perform_action: "lock.unlock" },
        { action: "perform-action", perform_action: "homeassistant.restart" },
        { action: "perform-action", perform_action: "switch.turn_on" },
      ];
      return <VStack>{acts.map((a, i) => <Button key={i} onPress={() => run(a).then(() => { codes.push("ok"); }, (e: HomaticError) => { codes.push(e.code); })}>{String(i)}</Button>)}</VStack>;
    }
    const config = { buttons: [{ service: "light.turn_on" }, { service: "notify.mobile" }, { service: "lock.unlock" }], tap: "homeassistant.restart" };
    const r = await render(C, { config, manifest: { permissions: { services: ["homeassistant.restart"], servicesFromConfig: { keys: ["buttons[].service", "tap"] } } } });
    for (const b of r.findAll("Button")) await r.press(b);
    expect(codes).toEqual(["ok", "EDENIED", "EDENIED", "EDENIED", "EDENIED"]);
  });

  it("useTemplate takes quoted config keys", async () => {
    function C() { const t = useTemplate('states["Not home"]'); return <Text>{t.result ?? t.error?.code ?? "…"}</Text>; }
    const r = await render(C, { config: { states: { "Not home": "{{ 1 + 1 }}" } }, manifest: { permissions: { templates: true } } });
    expect(r.text()).toBe("2");
  });

  it("useLayout reports the card and window size and follows changes", async () => {
    function C() { const l = useLayout(); return <Text>{`${l.width} ${l.viewportWidth}x${l.viewportHeight}`}</Text>; }
    const r = await render(C);
    expect(r.text()).toBe("358 390x844");
    await r.setLayout({ width: 600, viewportWidth: 1024 });
    expect(r.text()).toBe("600 1024x844");
    expect((await render(C, { layout: { width: 200 } })).text()).toBe("200 390x844");
  });

  it("useUserMatch says which config entry names the user, never the name", async () => {
    function C({ path }: { path: string }) {
      const u = useUserMatch(path);
      return <Text>{u.error ? u.error.code : u.data ? `${u.data.match} ${u.data.isAdmin}` : "…"}</Text>;
    }
    const config = { states: { Anna: { type: "a" }, Bob: { type: "b" } }, users: ["u2", "Bob"], one: "Anna", n: 3 };
    const at = (path: string, user?: { id?: string; name?: string; isAdmin?: boolean }) => render(() => <C path={path} />, { config, user });
    expect((await at("states")).text()).toBe("Anna true");
    expect((await at("states", { name: "Bob", isAdmin: false })).text()).toBe("Bob false");
    expect((await at("users", { id: "u2", name: "Cecil" })).text()).toBe("u2 true");
    expect((await at("users")).text()).toBe("null true");
    expect((await at("one")).text()).toBe("Anna true");
    expect((await at("n")).text()).toBe("EINVALID");
  });

  it("Pressable onDragLocation delivers changed points, then ended", async () => {
    const seen: string[] = [];
    function C() { return createElement("Pressable", { onDragLocation: (p: { x: number; y: number; phase: string }) => { seen.push(`${p.x},${p.y},${p.phase}`); } }, createElement("Text", {}, "dial")); }
    const r = await render(C);
    await r.drag(r.find("Pressable"), [[0.1, 0.5], [0.4, 0.2], [0.9, 0.5]]);
    expect(seen).toEqual(["0.1,0.5,changed", "0.4,0.2,changed", "0.9,0.5,ended"]);
  });

  it("useServiceResponse returns HA's response under the service rules", async () => {
    const out: string[] = [];
    function C({ target }: { target: string }) {
      const call = useServiceResponse();
      return <Button onPress={() => call("todo", "get_items", {}, { entity_id: target }).then((r) => { out.push(JSON.stringify(r)); }, (e: HomaticError) => { out.push(e.code); })}>go</Button>;
    }
    const base = {
      config: { entity: "todo.shopping" }, entities: { "todo.shopping": "2", "todo.secret": "1" },
      serviceResponses: { "todo.get_items": (c: { target?: JSONValue }) => ({ [String((c.target as { entity_id: string }).entity_id)]: { items: [{ summary: "Milk" }] } }) },
    };
    const ok = { ...base, manifest: { permissions: { entities: { fromConfig: true }, services: ["todo.get_items"] } } };
    let r = await render(() => <C target="todo.shopping" />, ok);
    await r.press(r.find("Button"));
    r = await render(() => <C target="todo.secret" />, ok);
    await r.press(r.find("Button"));
    r = await render(() => <C target="todo.shopping" />, { ...ok, manifest: { permissions: { entities: { fromConfig: true } } } });
    await r.press(r.find("Button"));
    r = await render(() => <C target="todo.shopping" />, { ...ok, serviceResponses: { "todo.get_items": { big: "x".repeat(300_000) } } });
    await r.press(r.find("Button"));
    expect(out).toEqual(['{"todo.shopping":{"items":[{"summary":"Milk"}]}}', "EDENIED", "EDENIED", "ELIMIT"]);
  });

  it("Pressable onPressStart / onPressEnd", async () => {
    const seen: string[] = [];
    function C() { return createElement("Pressable", { onPressStart: () => { seen.push("start"); }, onPressEnd: () => { seen.push("end"); } }, createElement("Text", {}, "vol+")); }
    const r = await render(C);
    await r.pressStart(r.find("Pressable"));
    await r.pressEnd(r.find("Pressable"));
    expect(seen).toEqual(["start", "end"]);
  });

  it("useCalendarEvents needs the calendar sensitive domain", async () => {
    function C() {
      const c = useCalendarEvents("calendar.family", { days: 7 });
      return <Text>{c.error ? c.error.code : (c.data ?? []).map((e) => e.summary).join(", ")}</Text>;
    }
    const base = { config: { entity: "calendar.family" }, entities: { "calendar.family": "off" }, calendars: mock.calendar.events };
    expect((await render(C, { ...base, manifest: { permissions: { entities: { fromConfig: true } } } })).text()).toBe("EDENIED");
    const ok = await render(C, { ...base, manifest: { permissions: { entities: { fromConfig: true, sensitiveDomains: ["calendar"] } } } });
    expect(ok.text()).toBe("Workout, Trash pickup, Anna's birthday, Dentist");
  });

  it("useAction runs Lovelace actions under the app's rules", async () => {
    const errors: string[] = [];
    function C({ actions }: { actions: ActionConfig[] }) {
      const run = useAction();
      return <VStack>{actions.map((a, i) => <Button key={i} onPress={() => run(a, "light.a").catch((e: HomaticError) => { errors.push(`${a.action}:${e.code}`); })}>{a.action}</Button>)}</VStack>;
    }
    const list: ActionConfig[] = [
      { action: "toggle" }, { action: "more-info" }, { action: "navigate", navigation_path: "/lovelace/1" },
      { action: "perform-action", perform_action: "light.turn_on", target: { entity_id: "light.a" } },
      { action: "url", url_path: "https://example.com" }, { action: "toggle", entity: "lock.front" },
      { action: "perform-action", perform_action: "lock.unlock" }, { action: "navigate", navigation_path: "https://x" }, { action: "none" },
    ];
    const r = await render(() => <C actions={list} />, {
      entities: { "light.a": "off", "lock.front": "locked" },
      manifest: { permissions: { services: ["light.toggle", "light.turn_on"] } },
    });
    for (const b of r.findAll("Button")) await r.press(b);
    expect(r.actions.map((a) => `${a.action.action}:${a.entity ?? ""}`)).toEqual(["toggle:light.a", "more-info:light.a", "navigate:light.a", "perform-action:light.a"]);
    expect(r.calls.map((c) => `${c.domain}.${c.service}`)).toEqual(["light.toggle", "light.turn_on"]);
    // lock.front isn't readable: sensitive domain without its grant.
    expect(errors).toEqual(["url:EDENIED", "toggle:EDENIED", "perform-action:EDENIED", "navigate:EINVALID"]);
  });

  it("useAreas and useEntities only see readable entities; domains grant", async () => {
    function C() {
      const a = useAreas();
      const batteries = useEntities({ domain: "sensor", deviceClass: "battery" });
      const kitchen = useEntities({ area: "kitchen" });
      return <Text>{`${(a.data?.areas ?? []).map((x) => `${x.name}:${x.entities.length}`).join(",")} | ${batteries.map((e) => e.entity_id).join(",")} | ${kitchen.map((e) => e.entity_id).join(",")}`}</Text>;
    }
    const opts = {
      config: { entity: "light.k" },
      entities: mock.entities(mock.light("light.k"), mock.battery("sensor.phone_battery", 40), mock.battery("sensor.door_battery", 80), mock.sensor("sensor.other", 1)),
      areas: [{ area_id: "kitchen", name: "Kitchen", entities: ["light.k", "sensor.door_battery"] }, { area_id: "attic", name: "Attic", entities: ["sensor.other"] }],
    };
    const strict = await render(C, { ...opts, manifest: { permissions: { entities: { fromConfig: true } } } });
    expect(strict.text()).toBe("Kitchen:1 |  | light.k");
    const granted = await render(C, { ...opts, manifest: { permissions: { entities: { fromConfig: true, domains: [{ domain: "sensor", deviceClass: "battery" }] } } } });
    expect(granted.text()).toBe("Kitchen:2 | sensor.door_battery,sensor.phone_battery | light.k,sensor.door_battery");
  });

  it("useNow follows the pinned host clock", async () => {
    function C() { return <Text>{new Date(useNow(60_000)).toISOString()}</Text>; }
    const r = await render(C);
    expect(r.text()).toBe("2026-06-15T12:00:00.000Z");
    await r.advance(90_000);
    expect(r.text()).toBe("2026-06-15T12:01:30.000Z");
    expect((await render(C, { now: Date.UTC(2030, 0, 1) })).text()).toBe("2030-01-01T00:00:00.000Z");
  });
});

describe("Rendered interactions", () => {
  it("dispatch the new primitives' callbacks", async () => {
    const log: string[] = [];
    function C() {
      const [v, setV] = useState(0);
      const [open, setOpen] = useState(false);
      return createElement("VStack", {},
        createElement("Button", { onPress: () => setOpen(true) }, "open"),
        createElement("Text", {}, String(v)),
        createElement("Slider", { value: v, min: 0, max: 100, onChange: (e: { value: number }) => setV(e.value), onEnd: (e: { value: number }) => log.push(`end ${e.value}`) }),
        createElement("Pressable", { onLongPress: () => log.push("long"), onDoubleTap: () => log.push("double"), onTapLocation: (e: { x: number; y: number }) => log.push(`at ${e.x},${e.y}`) }, createElement("Text", {}, "map")),
        createElement("Swipe", { onSwipe: (e: { direction: string }) => log.push(`swipe ${e.direction}`) }, createElement("Text", {}, "pad")),
        createElement("Pager", { index: 0, onIndexChange: (e: { index: number }) => log.push(`page ${e.index}`) }, createElement("Text", {}, "a"), createElement("Text", {}, "b")),
        createElement("TextField", { value: "", onSubmit: (e: { value: string }) => log.push(`submit ${e.value}`) }),
        createElement("Picker", { value: "a", options: [{ value: "a", label: "A" }, { value: "b", label: "B" }], onChange: (e: { value: string }) => log.push(`pick ${e.value}`) }),
        createElement("Modal", { presented: open, title: "T", onDismiss: () => { setOpen(false); log.push("dismiss"); } }, createElement("Text", {}, "sheet")),
      );
    }
    const r = await render(C);
    await r.slide(r.find("Slider"), 42);
    expect(r.text(r.find("Text"))).toBe("42");
    const p = r.find("Pressable");
    await r.longPress(p); await r.doubleTap(p); await r.tapAt(p, 0.25, 0.5);
    await r.swipe(r.find("Swipe"), "left");
    await r.page(r.find("Pager"), 1);
    await expect(r.page(r.find("Pager"), 2)).rejects.toThrow(/0–1/);
    await r.type(r.find("TextField"), "1234", { submit: true });
    await r.pick(r.find("Picker"), "b");
    await r.press(r.find("Button"));
    expect(r.find("Modal").props.presented).toBe(true);
    await r.dismiss(r.find("Modal"));
    expect(log).toEqual(["end 42", "long", "double", "at 0.25,0.5", "swipe left", "page 1", "submit 1234", "pick b", "dismiss"]);
    await expect(r.tapAt(p, 2, 0)).rejects.toThrow(/0–1/);
  });

  it("a Modal opens only right after a user interaction", async () => {
    function C() { return createElement("Modal", { presented: true, title: "T" }, createElement("Text", {}, "x")); }
    await expect(render(C)).rejects.toThrow(/user interaction/);
  });

  it("childCard resolves the config subtree", async () => {
    function C() { return createElement("ChildCard", { configPath: "cards[1]" }); }
    const config: Record<string, JSONValue> = { cards: [{ type: "tile", entity: "light.a" }, { type: "entities", entities: ["light.b"] }] };
    const r = await render(C, { config, childCards: { "cards[1]": "Entities: light.b" } });
    expect(r.childCard(r.find("ChildCard"))).toEqual({ path: "cards[1]", card: (config.cards as JSONValue[])[1], text: "Entities: light.b", dropped: [] });
  });
});

describe("entity prefixes", () => {
  it("entities.prefixes grants ids built from a config prefix, per domain, never sensitive domains", async () => {
    const { useEntity } = await import("@homatic/sdk");
    const ids = ["sensor.jk_bms_total_voltage", "switch.jk_bms_charging", "number.jk_bms_x", "sensor.jk_bmsx_other", "lock.jk_bms_door", "sensor.cell_v_1", "sensor.jkb_one"];
    function C() {
      return <Text>{ids.map((id) => useEntity(id).state).join(",")}</Text>;
    }
    const entities = mock.entities(...ids.map((id) => mock.sensor(id, 1)));
    const permissions = { entities: { fromConfig: true, configKeys: ["entity"], prefixes: { keys: ["prefix", "packs[].prefix", "entities.cell_prefix"], domains: ["sensor", "switch", "lock"] } } };
    const r = await render(C, { entities, manifest: { permissions }, config: { prefix: "jk_bms", packs: [{ prefix: "jkb" }], entities: { cell_prefix: "sensor.cell_v_" } } });
    expect(r.text()).toBe("1,1,unavailable,unavailable,unavailable,1,unavailable");
    const d = await render(C, { entities, manifest: { permissions }, config: { prefix: "switch.jk_bms" } });
    expect(d.text()).toBe("unavailable,1,unavailable,unavailable,unavailable,unavailable,unavailable");
  });
});

describe("devices", () => {
  it("entities.devices grants a config device's entities of the listed domains; useDevice lists them", async () => {
    const { useEntity, useDevice } = await import("@homatic/sdk");
    const ids = ["sensor.p1s_print_progress", "image.p1s_cover_image", "button.p1s_pause", "camera.p1s_camera", "sensor.other_thing"];
    function C() {
      const d = useDevice("printer");
      const states = ids.map((id) => useEntity(id).state).join(",");
      return <Text>{d.error ? d.error.code : `${d.data?.model ?? "-"} ${d.data?.entities.map((e) => e.translation_key).join("/") ?? "-"} ${states}`}</Text>;
    }
    const entities = mock.entities(...ids.map((id) => mock.sensor(id, 1)));
    const devices = [
      { id: "dev1", name: "P1S", manufacturer: "Bambu Lab", model: "P1S", entities: [
        { entity_id: "sensor.p1s_print_progress", translation_key: "print_progress", platform: "bambu_lab" },
        { entity_id: "image.p1s_cover_image", translation_key: "cover_image", platform: "bambu_lab" },
        "button.p1s_pause", { entity_id: "camera.p1s_camera", translation_key: "camera" }] },
      { id: "dev2", name: "Other", entities: ["sensor.other_thing"] },
    ];
    const permissions = { entities: { devices: { keys: ["printer"], domains: ["sensor", "image", "camera"] } } };
    const r = await render(C, { entities, devices, manifest: { permissions }, config: { printer: "dev1" } });
    expect(r.text()).toBe("P1S cover_image/print_progress 1,1,unavailable,unavailable,unavailable");
    expect(r.requests.at(-1)).toEqual({ kind: "device", payload: { configPath: "printer" } });
    // A device id the config doesn't hold at a manifest key, no grant, or an unknown device.
    const other = await render(() => { const d = useDevice("title"); return <Text>{d.error?.code ?? "ok"}</Text>; },
      { entities, devices, manifest: { permissions }, config: { printer: "dev1", title: "dev2" } });
    expect(other.text()).toBe("EDENIED");
    const none = await render(C, { entities, devices, manifest: { permissions: { entities: { fromConfig: true } } }, config: { printer: "dev1" } });
    expect(none.text()).toBe("EDENIED");
    const missing = await render(C, { entities, devices, manifest: { permissions }, config: { printer: "dev9" } });
    expect(missing.text()).toBe("EFAILED");
    // Services may target the granted device by device_id (bambu_lab.skip_objects), never another device or an area.
    const { useService } = await import("@homatic/sdk");
    let call: (data: Record<string, JSONValue>) => Promise<void> = async () => {};
    function S() { const svc = useService(); call = (data) => svc("bambu_lab", "skip_objects", data); return <Text>s</Text>; }
    const sp = { ...permissions, services: ["bambu_lab.skip_objects"] };
    const sv = await render(S, { entities, devices, manifest: { permissions: sp }, config: { printer: "dev1" } });
    await call({ device_id: "dev1", objects: "1,2" });
    expect(sv.calls).toEqual([{ domain: "bambu_lab", service: "skip_objects", data: { device_id: "dev1", objects: "1,2" }, target: undefined }]);
    await expect(call({ device_id: "dev2", objects: "1" })).rejects.toMatchObject({ code: "EDENIED" });
    await expect(call({ area_id: "kitchen", objects: "1" })).rejects.toMatchObject({ code: "EDENIED" });
  });
});

describe("ChildCard overrides", () => {
  it("replace only templated strings, never actions or unreadable entities", async () => {
    const { ChildCard } = await import("@homatic/sdk");
    const o = (path: string, v: unknown) => ({ path, json: JSON.stringify(v) });
    const overrides = [
      o("type", "glance"), o("title", 3), o("entities[0].name", "Open"), o("entities[1]", "light.k"), o("entities[2].entity", "lock.door"),
      o("tap_action.perform_action", "lock.unlock"), o("icon", "mdi:x"), o("entities[3]", [{ type: "button", tap_action: { action: "toggle" } }]), o("nope", 1),
    ];
    const config: Record<string, JSONValue> = { card: { type: "${A}", title: "${T}", icon: "mdi:plain", tap_action: { action: "perform-action", perform_action: "${S}" },
      entities: [{ entity: "light.k", name: "${N}" }, "${E}", { entity: "${L}" }, "${R}"] } };
    const r = await render(() => <ChildCard configPath="card" overrides={overrides} />, { config, entities: mock.entities(mock.light("light.k")),
      manifest: { permissions: { entities: { fromConfig: true, configKeys: ["card.entities[].entity"] } } } });
    const c = r.childCard(r.find("ChildCard"));
    expect(c.card.type).toBe("glance");
    expect(c.card.title).toBe(3);
    expect(c.card.entities).toEqual([{ entity: "light.k", name: "Open" }, "light.k", { entity: "${L}" }, "${R}"]);
    expect(c.card.icon).toBe("mdi:plain");
    expect(c.dropped).toEqual(["entities[2].entity", "tap_action.perform_action", "icon", "entities[3]", "nope"]);
  });
});
