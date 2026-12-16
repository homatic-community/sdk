// JavaScriptCore has no DOM, no timers and no `console`. These run before React loads (React captures
// `setTimeout` and friends at module evaluation).
import { host } from "./host.ts";

type Fn = (...a: unknown[]) => void;
const g = globalThis as Record<string, unknown>;

const timers = new Map<number, { fn: Fn; args: unknown[]; interval?: number }>();
let nextTimer = 1;
const MAX_TIMERS = 256;

function schedule(fn: Fn, ms: unknown, args: unknown[], interval: boolean): number {
  if (typeof fn !== "function") return 0;
  if (timers.size >= MAX_TIMERS) throw new Error("ELIMIT: too many timers");
  const id = nextTimer++;
  const delay = Math.max(0, Math.min(Number(ms) || 0, 2 ** 31 - 1));
  timers.set(id, { fn, args, interval: interval ? Math.max(delay, 16) : undefined });
  host.setTimeout(id, interval ? Math.max(delay, 16) : delay);
  return id;
}

function cancel(id: unknown) {
  const n = Number(id);
  if (timers.delete(n)) host.clearTimeout(n);
}

/** Called by the host when timer `id` is due. */
export function fireTimer(id: number) {
  const t = timers.get(id);
  if (!t) return;
  if (t.interval !== undefined) host.setTimeout(id, t.interval); else timers.delete(id);
  t.fn(...t.args);
}

export function timerCount() { return timers.size; }

g.setTimeout = (fn: Fn, ms?: number, ...args: unknown[]) => schedule(fn, ms, args, false);
g.setInterval = (fn: Fn, ms?: number, ...args: unknown[]) => schedule(fn, ms, args, true);
g.clearTimeout = cancel;
g.clearInterval = cancel;
if (typeof g.queueMicrotask !== "function") {
  g.queueMicrotask = (fn: () => void) => { Promise.resolve().then(fn); };
}
// React's scheduler prefers MessageChannel; a timer-backed shim keeps it on one path.
if (typeof g.MessageChannel !== "function") {
  g.MessageChannel = class {
    port1: { onmessage: ((e: unknown) => void) | null } = { onmessage: null };
    port2 = { postMessage: (data: unknown) => { schedule(() => this.port1.onmessage?.({ data }), 0, [], false); } };
  };
}

const fmt = (a: unknown[]) => a.map((x) => {
  if (typeof x === "string") return x;
  if (x instanceof Error) return `${x.name}: ${x.message}`;
  try { return JSON.stringify(x); } catch { return String(x); }
}).join(" ").slice(0, 1000);
g.console = {
  log: (...a: unknown[]) => host.log("info", fmt(a)),
  info: (...a: unknown[]) => host.log("info", fmt(a)),
  debug: (...a: unknown[]) => host.log("debug", fmt(a)),
  warn: (...a: unknown[]) => host.log("warn", fmt(a)),
  error: (...a: unknown[]) => host.log("error", fmt(a)),
};
