// Deterministic building blocks, ported from the app's demo mode (ios-app HANative/Core/MockBackend.swift) so the
// web storybook and the app show the same data. All times here are UTC; the app's parity test pins UTC as well.
// Parity samples: test/fixtures/mock-parity.json (checked by test/mock.test.ts and by the app's MockBackend test).

/** The fixed "now" of stories and tests: 2026-06-15 12:00 UTC (a Monday). */
export const MOCK_NOW = Date.UTC(2026, 5, 15, 12, 0, 0);

const FNV_OFFSET = 1469598103934665603n;
const FNV_PRIME = 1099511628211n;
const MASK = (1n << 64n) - 1n;
const utf8 = new TextEncoder();

/** Stable per-entity number in 0…1 (FNV-1a 64 over the id's UTF-8, mod 10 000), like the app's `seed`. */
export function seed(id: string): number {
  let h = FNV_OFFSET;
  for (const b of utf8.encode(id)) h = ((h ^ BigInt(b)) * FNV_PRIME) & MASK;
  return Number(h % 10_000n) / 10_000;
}

/** Swift's `rounded()`: to nearest, halves away from zero. */
export function round(x: number): number { return Math.sign(x) * Math.round(Math.abs(x)); }
export const round1 = (x: number) => round(x * 10) / 10;
export const round2 = (x: number) => round(x * 100) / 100;

/** Smooth daily wave around `base` at `t` (epoch seconds), like the app's `wave`. */
export function wave(id: string, base: number, t: number): number {
  const k = seed(id);
  const amp = Math.max(Math.abs(base) * 0.12, 0.8);
  const v = base + amp * Math.sin(2 * Math.PI * (t / 86400 + k)) + amp * 0.35 * Math.sin(2 * Math.PI * (t / 9000 + k * 3));
  return round1(v);
}

const PAIRS: [string, string][] = [["on", "off"], ["open", "closed"], ["locked", "unlocked"], ["playing", "paused"], ["home", "not_home"], ["heat", "off"], ["detected", "clear"]];

/** The other state of a two-state entity (`on` ↔ `off`, `open` ↔ `closed`…), else `undefined`. */
export function opposite(s: string): string | undefined {
  for (const [a, b] of PAIRS) { if (s === a) return b; if (s === b) return a; }
  return undefined;
}

/** UTC hour (0–23) of `t` epoch seconds. */
export const hourOf = (t: number) => new Date(t * 1000).getUTCHours();

export const SOLAR = "sensor.mock_solar";
export const GRID_IMPORT = "sensor.mock_grid_import";
export const GRID_EXPORT = "sensor.mock_grid_export";
export const GAS = "sensor.mock_gas";
export const WATER = "sensor.mock_water";
export const DEVICES = ["sensor.mock_device_washer", "sensor.mock_device_fridge", "sensor.mock_device_tv"] as const;

/** Hourly rate of the energy mocks at `t` epoch seconds (solar follows the sun), like the app's `energyRate`. */
export function energyRate(id: string, t: number): number | undefined {
  const hour = hourOf(t);
  const sun = Math.max(0, Math.sin(Math.PI * (hour - 6.5) / 11));
  switch (id) {
    case SOLAR: return sun * 1.6;
    case GRID_EXPORT: return sun * 0.6;
    case GAS: return 0.08 + (hour < 7 || hour > 20 ? 0.12 : 0.04);
    case WATER: return (hour >= 7 && hour <= 9) || (hour >= 18 && hour <= 21) ? 22 : 3;
    case DEVICES[0]: return hour >= 10 && hour <= 12 ? 0.7 : 0;
    case DEVICES[1]: return 0.06;
    case DEVICES[2]: return hour >= 19 && hour <= 23 ? 0.12 : 0.005;
    default: return undefined;
  }
}

/** ISO 8601 without milliseconds. */
export const iso = (msTime: number) => new Date(msTime).toISOString().replace(/\.\d{3}Z$/, "Z");
/** `YYYY-MM-DD` (UTC). */
export const day = (msTime: number) => new Date(msTime).toISOString().slice(0, 10);
/** Start of the UTC day of `msTime`. */
export const startOfDay = (msTime: number) => Math.floor(msTime / 86_400_000) * 86_400_000;
