import { describe, expect, it } from "vitest";
import { mock } from "@homatic/testing";
import parity from "./fixtures/mock-parity.json" with { type: "json" };

const H = 3600_000;

describe("mock generators", () => {
  it("match the app's MockBackend parity samples", () => {
    for (const s of parity.seed) expect(mock.seed(s.id)).toBe(s.value);
    for (const s of parity.wave) expect(mock.wave(s.id, s.base, s.t)).toBe(s.value);
    for (const s of parity.energyRate) expect(mock.energyRate(s.id, s.t)).toBeCloseTo(s.value, 12);
    const nh = parity.numericHistory;
    const pts = mock.history.auto(nh.id, { start: nh.start * 1000, end: nh.end * 1000 }, mock.sensor(nh.id, Number(nh.state)))!;
    expect(pts.slice(0, nh.points.length).map((p) => ({ t: p.t / 1000, v: p.v }))).toEqual(nh.points);
    const fl = parity.flips;
    const flips = mock.history.auto(fl.id, { start: fl.start * 1000, end: fl.end * 1000 }, mock.binarySensor(fl.id, fl.state === "on"))!;
    expect(flips.map((p) => ({ t: p.t / 1000, s: p.s }))).toEqual(fl.points);
    const st = parity.solarStatistics;
    expect(mock.statistics(st.id, { start: st.start * 1000, end: st.end * 1000, period: "hour" }, undefined)!.map((r) => r.change)).toEqual(st.change);
  });

  it("is deterministic and grid-aligned", () => {
    const e = mock.sensor("sensor.t", 20);
    const a = mock.history.auto("sensor.t", { start: mock.NOW - 24 * H, end: mock.NOW }, e)!;
    const b = mock.history.auto("sensor.t", { start: mock.NOW - 24 * H + 1000, end: mock.NOW + 1000 }, e)!;
    expect(a.slice(1, 5)).toEqual(b.slice(1, 5));
    expect(a.length).toBeGreaterThan(100);
    expect(a.every((p) => typeof p.v === "number")).toBe(true);
  });

  it("history.auto picks by domain; climate carries attributes", () => {
    const c = mock.climate("climate.lr", { current_temperature: 20 });
    const pts = mock.history.auto("climate.lr", { start: mock.NOW - 6 * H, end: mock.NOW, attribute: "current_temperature" }, c)!;
    expect(pts[0].s).toBe("heat");
    expect(typeof pts[0].v).toBe("number");
    expect(pts[0].a).toBe(pts[0].v);
    const l = mock.history.auto("light.x", { start: mock.NOW - 24 * H, end: mock.NOW }, mock.light("light.x"))!;
    expect(new Set(l.map((p) => p.s))).toEqual(new Set(["on", "off"]));
    expect(l.at(-1)!.s).toBe("on");
  });

  it("statistics: counters grow, measurements have mean/min/max", () => {
    const q = { start: mock.NOW - 24 * H, end: mock.NOW, period: "hour" as const };
    const energy = mock.statistics("sensor.energy", q, mock.sensor("sensor.energy", 1200, { unit: "kWh", state_class: "total_increasing" }))!;
    expect(energy).toHaveLength(24);
    expect(energy[23].sum).toBeGreaterThan(energy[0].sum!);
    const temp = mock.statistics("sensor.t", q, mock.sensor("sensor.t", 21))!;
    expect(temp[0].min).toBeLessThan(temp[0].max!);
    const days = mock.statistics(mock.energy.SOLAR, { start: mock.NOW - 7 * 24 * H, end: mock.NOW, period: "day" }, undefined)!;
    expect(days[1].end - days[1].start).toBe(24 * H);
  });

  it("forecast, calendar and logbook are relative to now", () => {
    const daily = mock.forecast.daily("weather.home", mock.weather("weather.home"));
    expect(daily).toHaveLength(7);
    expect(daily[0].datetime).toBe("2026-06-15T00:00:00Z");
    expect(daily.every((d) => d.templow! < d.temperature!)).toBe(true);
    expect(mock.forecast.hourly("weather.home")).toHaveLength(24);
    const ev = mock.calendar.events("calendar.family", { start: mock.NOW, end: mock.NOW + 7 * 24 * H, now: mock.NOW }, undefined)!;
    expect(ev.map((e) => e.summary)).toEqual(["Workout", "Trash pickup", "Anna's birthday", "Dentist"]);
    expect(ev[2]).toMatchObject({ allDay: true, start: "2026-06-17", end: "2026-06-18" });
    const log = mock.logbook("light.x", { start: mock.NOW - 48 * H, end: mock.NOW }, mock.light("light.x"))!;
    expect(log.length).toBeGreaterThan(2);
    expect(log.some((x) => x.cause?.kind === "automation")).toBe(true);
  });

  it("entity builders use HA attributes and feature bits", () => {
    const l = mock.light("light.desk", { rgb: [255, 0, 0] });
    expect(l.attributes).toMatchObject({ color_mode: "rgb", rgb_color: [255, 0, 0], supported_color_modes: ["color_temp", "rgb"] });
    expect(mock.light("light.off", { on: false }).attributes.brightness).toBeNull();
    const cv = mock.cover("cover.blind", { position: 40 });
    expect(cv.state).toBe("open");
    expect(Number(cv.attributes.supported_features) & mock.FEATURES.cover.SET_POSITION).toBeTruthy();
    expect(Number(mock.cover("cover.gate").attributes.supported_features) & mock.FEATURES.cover.SET_POSITION).toBe(0);
    expect(mock.vacuum("vacuum.r", { unavailable: true }).state).toBe("unavailable");
    expect(mock.battery("sensor.phone_battery", 15).attributes).toMatchObject({ device_class: "battery", unit_of_measurement: "%" });
    expect(Object.keys(mock.entities(l, cv))).toEqual(["light.desk", "cover.blind"]);
  });
});
