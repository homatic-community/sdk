// Hook data generators (history, statistics, logbook, forecast, calendar), ported from the app's demo mode.
// Each one can be passed directly as a `render()` fixture, e.g. `history: mock.history.auto`.
import type { CalendarEvent, ForecastItem, ForecastType, HassEntity, HistoryPoint, JSONValue, LogbookEntry, StatisticsPeriod, StatisticsRow } from "@homatic/sdk";
import { GRID_EXPORT, GRID_IMPORT, day, energyRate, hourOf, iso, opposite, round1, round2, seed, startOfDay, wave } from "./core.ts";

/** Window of a history/logbook fixture call, epoch ms. */
export interface HistoryQuery { start: number; end: number; attribute?: string }
export type HistoryFixture = (id: string, q: HistoryQuery, entity: HassEntity | undefined) => HistoryPoint[] | undefined;
export interface StatisticsQuery { start: number; end: number; period: StatisticsPeriod }
export type StatisticsFixture = (id: string, q: StatisticsQuery, entity: HassEntity | undefined) => StatisticsRow[] | undefined;
export type LogbookFixture = (id: string, q: HistoryQuery, entity: HassEntity | undefined) => LogbookEntry[] | undefined;
export interface ForecastQuery { type: ForecastType; now: number }
export type ForecastFixture = (id: string, q: ForecastQuery, entity: HassEntity | undefined) => ForecastItem[] | undefined;
export interface CalendarQuery { start: number; end: number; now: number }
export type CalendarFixture = (id: string, q: CalendarQuery, entity: HassEntity | undefined) => CalendarEvent[] | undefined;

const num = (v: JSONValue | undefined) => typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : undefined;

function point(tSec: number, s: string, attrs?: Record<string, JSONValue>, attribute?: string): HistoryPoint {
  const p: HistoryPoint = { t: tSec * 1000, s };
  const raw = attribute ? (attrs?.[attribute] ?? null) : s;
  const v = num(raw);
  if (v !== undefined) p.v = v;
  if (attribute) p.a = raw;
  return p;
}

/** Thermostat history: the measured temperature waves, the target follows a day/night schedule. */
function climateHistory(id: string, e: HassEntity | undefined, s: number, end: number, attribute?: string): HistoryPoint[] {
  const step = Math.max(600, Math.floor((end - s) / 144 / 600) * 600);
  const baseT = num(e?.attributes.current_temperature) ?? 21;
  const pts: HistoryPoint[] = [];
  for (let t = Math.floor(s / step) * step; t <= end; t += step) {
    const measured = wave(id, baseT, t);
    const h = hourOf(t);
    const target = h >= 6 && h < 22 ? 21.5 : 19;
    pts.push(point(Math.max(t, s), "heat", { current_temperature: measured, temperature: target, hvac_action: measured < target - 0.2 ? "heating" : "idle" }, attribute));
  }
  return pts;
}

function humidifierHistory(id: string, e: HassEntity, s: number, end: number, attribute?: string): HistoryPoint[] {
  const step = Math.max(600, Math.floor((end - s) / 144 / 600) * 600);
  const baseH = num(e.attributes.current_humidity) ?? 45, target = num(e.attributes.humidity) ?? 50;
  const pts: HistoryPoint[] = [];
  for (let t = Math.floor(s / step) * step; t <= end; t += step) {
    const measured = wave(id, baseH, t);
    pts.push(point(Math.max(t, s), e.state, { current_humidity: measured, humidity: target, action: e.state === "on" && measured < target - 1 ? "humidifying" : "idle" }, attribute));
  }
  return pts;
}

/** Numeric history: a smooth daily wave around `base` (default: the entity's current value). */
function waveHistory(id: string, base: number, s: number, end: number, attribute?: string): HistoryPoint[] {
  const step = Math.max(300, Math.floor((end - s) / 200 / 300) * 300);
  const pts: HistoryPoint[] = [];
  for (let t = Math.floor(s / step) * step; t <= end; t += step) {
    const v = wave(id, base, t);
    pts.push(attribute ? point(Math.max(t, s), "on", { [attribute]: v }, attribute) : point(Math.max(t, s), String(v)));
  }
  return pts;
}

/** Discrete history: flips between `state` and its opposite on an entity-specific rhythm, ends in `state`. */
function flipHistory(id: string, state: string, s: number, end: number): HistoryPoint[] {
  const other = opposite(state) ?? state;
  const period = 3600 * (2 + 5 * seed(id));
  const pts: HistoryPoint[] = [];
  for (let t = Math.floor(s / period) * period; t <= end; t += period) {
    const k = Math.round(t / period);
    const v = k % 3 === 0 ? other : state;
    if (pts[pts.length - 1]?.s !== v) pts.push(point(Math.max(t, s), v));
  }
  if (pts[pts.length - 1]?.s !== state) pts.push(point(end - 1800, state));
  return pts;
}

const sec = (q: { start: number; end: number }) => [q.start / 1000, q.end / 1000] as const;

/** History fixtures. Times are grid-aligned, so the same window always gives the same points. */
export const history = {
  /** Numeric wave around the entity's value (or `base`); usable as a fixture directly or as `wave(base)`. */
  wave: Object.assign(
    ((id, q, e) => { const [s, end] = sec(q); return waveHistory(id, num(q.attribute ? e?.attributes[q.attribute] : e?.state) ?? 20, s, end, q.attribute); }) as HistoryFixture,
    { around: (base: number): HistoryFixture => (id, q) => { const [s, end] = sec(q); return waveHistory(id, base, s, end, q.attribute); } },
  ),
  /** on/off, open/closed… flips ending in the entity's current state. */
  flips: ((id, q, e) => { const [s, end] = sec(q); return flipHistory(id, e?.state ?? "off", s, end); }) as HistoryFixture,
  /** Picks by domain and value like the app: thermostats, humidifiers, numbers (wave), the rest flips. */
  auto: ((id, q, e) => {
    if (!e) return undefined;
    const [s, end] = sec(q);
    const domain = id.split(".")[0];
    if (domain === "climate" || domain === "water_heater") return climateHistory(id, e, s, end, q.attribute);
    if (domain === "humidifier" && e.state !== "unavailable") return humidifierHistory(id, e, s, end, q.attribute);
    const base = num(q.attribute ? e.attributes[q.attribute] : e.state);
    if (base !== undefined) return waveHistory(id, base, s, end, q.attribute);
    return flipHistory(id, e.state, s, end);
  }) as HistoryFixture,
};

function bucketStart(t: number, period: StatisticsPeriod): number {
  const d = new Date(t * 1000);
  switch (period) {
    case "5minute": case "hour": return Math.floor(t / 3600) * 3600;
    case "day": return startOfDay(t * 1000) / 1000;
    case "week": { const sod = startOfDay(t * 1000) / 1000; return sod - ((d.getUTCDay() + 6) % 7) * 86400; }
    default: return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000;
  }
}
function bucketNext(t: number, period: StatisticsPeriod): number {
  switch (period) {
    case "5minute": return t + 300;
    case "hour": return t + 3600;
    case "day": return t + 86400;
    case "week": return t + 7 * 86400;
    default: { const d = new Date(t * 1000); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000; }
  }
}

/** Long-term statistics like the app: energy mocks sum their hourly rates, counters grow, measurements wave. */
export const statistics: StatisticsFixture = (id, q, e) => {
  const [s, end] = sec(q);
  const a = e?.attributes ?? {};
  const counter = ["total", "total_increasing"].includes(String(a.state_class ?? "")) || ["kWh", "Wh", "m³", "L"].includes(String(a.unit_of_measurement ?? ""))
    || id === GRID_IMPORT || id === GRID_EXPORT || energyRate(id, 0) !== undefined;
  const base = num(e?.state) ?? 20;
  const rows: StatisticsRow[] = [];
  let sum = 0;
  for (let t = bucketStart(s, q.period); t < end;) {
    const next = bucketNext(t, q.period);
    const row: StatisticsRow = { start: t * 1000, end: next * 1000 };
    if (energyRate(id, t) !== undefined) {
      let change = 0;
      for (let h = t; h < next; h += 3600) change += energyRate(id, h) ?? 0;
      change = round2(change);
      sum += change;
      Object.assign(row, { change, sum, state: sum });
    } else if (counter) {
      const hours = (next - t) / 3600;
      const rate = id === GRID_EXPORT ? 0.25 : 0.4 + 0.3 * seed(id);
      const change = round2(rate * hours * (1 + 0.5 * Math.sin(t / 30000 + seed(id) * 6)));
      sum += change;
      Object.assign(row, { change, sum, state: sum });
    } else {
      const mean = wave(id, base, t);
      const spread = Math.max(Math.abs(base) * 0.05, 0.3);
      Object.assign(row, { mean, min: round1(mean - spread), max: round1(mean + spread) });
    }
    rows.push(row);
    t = next;
  }
  return rows;
};

/** The generated history's changes: every second one by an automation, the others by a user. */
export const logbook: LogbookFixture = (id, q, e) => {
  const pts = history.auto(id, { start: q.start, end: q.end }, e) ?? [];
  return pts.slice(1).map((p, j) => ({
    when: p.t, entity_id: id, state: p.s,
    cause: (j + 1) % 2 === 0 ? { kind: "automation" as const, name: "Evening lights" } : { kind: "user" as const },
  }));
};

const CONDITIONS = ["sunny", "partlycloudy", "cloudy", "rainy", "partlycloudy", "sunny", "lightning-rainy", "fog"];

/** Forecasts around the entity's temperature: 7 days, 24 hours, or 14 day/night halves, starting today/this hour. */
export const forecast: ForecastFixture = (id, q, e) => {
  const base = num(e?.attributes.temperature) ?? 15;
  const k = seed(id);
  const pick = (n: number) => CONDITIONS[Math.floor(seed(`${id}#${n}`) * CONDITIONS.length)];
  const wet = (c: string) => c.includes("rain") || c === "pouring";
  if (q.type === "hourly") {
    const h0 = Math.floor(q.now / 3600_000) * 3600;
    return Array.from({ length: 24 }, (_, i) => {
      const t = h0 + i * 3600, c = pick(Math.floor(t / 10800));
      return { datetime: iso(t * 1000), condition: c, temperature: wave(id, base, t), precipitation: wet(c) ? round1(0.2 + 2 * seed(`${id}@${t}`)) : 0, precipitation_probability: wet(c) ? 60 : 5, humidity: Math.round(55 + 20 * Math.sin(t / 20000 + k)), wind_speed: round1(8 + 6 * seed(`${id}~${t}`)), wind_gust_speed: round1(14 + 10 * seed(`${id}!${t}`)), pressure: Math.round(1008 + 12 * seed(`${id}#${t}`)), apparent_temperature: round1(wave(id, base, t) - 1.5), dew_point: round1(wave(id, base, t) - 8) };
    });
  }
  const d0 = startOfDay(q.now) / 1000;
  const daily = (n: number) => {
    const dn = Math.floor((d0 + n * 86400) / 86400);
    const hi = round1(base + 3 * Math.sin(2 * Math.PI * (dn / 7 + k)) + 2), lo = round1(hi - 6 - 3 * seed(`${id}/${dn}`));
    return { dn, hi, lo, c: pick(dn) };
  };
  if (q.type === "twice_daily") {
    return Array.from({ length: 14 }, (_, i) => {
      const { dn, hi, lo, c } = daily(Math.floor(i / 2));
      const isDay = i % 2 === 0;
      return { datetime: iso((dn * 86400 + (isDay ? 6 : 18) * 3600) * 1000), is_daytime: isDay, condition: isDay ? c : c === "sunny" ? "clear-night" : c, temperature: isDay ? hi : lo, precipitation_probability: wet(c) ? 70 : 10 };
    });
  }
  return Array.from({ length: 7 }, (_, n) => {
    const { dn, hi, lo, c } = daily(n);
    return { datetime: iso(dn * 86400_000), condition: c, temperature: hi, templow: lo, precipitation: wet(c) ? round1(1 + 8 * seed(`${id}%${dn}`)) : 0, precipitation_probability: wet(c) ? 70 : 10, wind_speed: round1(8 + 10 * seed(`${id}~${dn}`)), wind_gust_speed: round1(16 + 14 * seed(`${id}!${dn}`)), wind_bearing: Math.round(360 * seed(`${id}^${dn}`)), pressure: Math.round(1005 + 15 * seed(`${id}#${dn}`)), apparent_temperature: round1(hi - 1), dew_point: round1(lo - 3), uv_index: Math.round(1 + 7 * seed(`${id}*${dn}`)) };
  });
};

/** Events relative to today (like the app): this evening, tomorrow morning, an all-day one, later in the week. */
export const calendar: CalendarFixture = (id, q) => {
  const d0 = startOfDay(q.now);
  const at = (d: number, h: number) => iso(d0 + d * 86_400_000 + h * 3_600_000);
  const all: CalendarEvent[] = [
    { calendar: id, summary: "Workout", start: at(0, 18), end: at(0, 19.5), allDay: false, location: "Sports hall" },
    { calendar: id, summary: "Trash pickup", start: at(1, 7), end: at(1, 7.5), allDay: false },
    { calendar: id, summary: "Anna's birthday", start: day(d0 + 2 * 86_400_000), end: day(d0 + 3 * 86_400_000), allDay: true },
    { calendar: id, summary: "Dentist", start: at(4, 10), end: at(4, 11), allDay: false },
  ];
  return all.filter((ev) => Date.parse(ev.end) > q.start && Date.parse(ev.start) < q.end);
};
