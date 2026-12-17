// The prelude: loaded once per plugin context, before the plugin bundle. It owns React and the SDK; plugin
// bundles import them as externals that resolve to `__homatic.modules`.
import { fireTimer, timerCount } from "./polyfills.ts";
import { host } from "./host.ts";
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import * as SDK from "@homatic/sdk";
import { createRenderer, PROTOCOL_VERSION } from "@homatic/renderer";
import { RootContext, RootStore, SharedStorage, HomaticError, type HomaticRoot, type StatePatch } from "@homatic/sdk/internal";
import type { HostBridge, JSONValue, RequestKind } from "@homatic/sdk";

export const RUNTIME_VERSION = "0.1.4";

let component: React.ComponentType | null = null;
const roots = new Map<number, HomaticRoot>();
const storage = new SharedStorage();
const pending = new Map<number, { resolve(v: JSONValue): void; reject(e: unknown): void }>();
let nextReq = 1;
const MAX_PENDING = 64;

function reportError(rootId: number, e: unknown) {
  const message = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  host.request(rootId, 0, "error", JSON.stringify({ message: message.slice(0, 500) }));
}

const renderer = createRenderer({
  commit: (rootId, ops) => host.commit(rootId, JSON.stringify(ops)),
  onError: reportError,
});

const bridge: HostBridge = {
  request(rootId: number, kind: RequestKind, payload: JSONValue) {
    if (pending.size >= MAX_PENDING) return Promise.reject(new HomaticError("ELIMIT"));
    const id = nextReq++;
    return new Promise<JSONValue>((resolve, reject) => {
      pending.set(id, { resolve, reject });
      host.request(rootId, id, kind, JSON.stringify(payload));
    });
  },
  log(level, message) { host.log(level, message); },
};

function Root({ root }: { root: HomaticRoot }) {
  return React.createElement(RootContext.Provider, { value: root }, React.createElement(component!));
}

function parse(json: string): unknown {
  try { return JSON.parse(json); } catch { return undefined; }
}

const api = Object.freeze({
  protocol: PROTOCOL_VERSION,
  version: RUNTIME_VERSION,
  modules: Object.freeze({ "react": React, "react/jsx-runtime": JSXRuntime, "@homatic/sdk": SDK }),

  /** Called once by the plugin bundle with its default export. */
  define(c: React.ComponentType) {
    if (component) throw new Error("plugin already defined");
    if (typeof c !== "function" && typeof c !== "object") throw new Error("plugin must export a component");
    component = c;
  },
  isDefined() { return component !== null; },

  /** init: {config, entities, theme, locale, epoch, storage} */
  mount(rootId: number, initJSON: string) {
    if (!component) throw new Error("no plugin defined");
    if (roots.has(rootId)) return;
    const init = (parse(initJSON) ?? {}) as StatePatch & { storage?: Record<string, JSONValue> };
    if (init.storage && roots.size === 0) storage.data = init.storage;
    const store = new RootStore(storage);
    store.apply(init);
    const root: HomaticRoot = { rootId, bridge, store };
    roots.set(rootId, root);
    renderer.render(rootId, React.createElement(Root, { root }));
  },
  /** A state patch (entities, config, theme, locale, epoch). */
  pushState(rootId: number, patchJSON: string) {
    const root = roots.get(rootId);
    const patch = parse(patchJSON) as StatePatch | undefined;
    if (!root || !patch) return;
    root.store.apply(patch);
    renderer.flush();
  },
  /** New card config (the user edited the dashboard). */
  update(rootId: number, configJSON: string) {
    const config = parse(configJSON);
    if (config && typeof config === "object") api.pushState(rootId, JSON.stringify({ config }));
  },
  unmount(rootId: number) {
    if (!roots.delete(rootId)) return;
    renderer.unmount(rootId);
  },
  dispatch(rootId: number, cbId: number, payloadJSON: string) {
    renderer.dispatch(rootId, cbId, parse(payloadJSON) ?? {});
  },
  /** Settles request `reqId`. `ok=false`: `json` is `{code}`. */
  resolve(reqId: number, ok: boolean, json: string) {
    const p = pending.get(reqId);
    if (!p) return;
    pending.delete(reqId);
    const v = parse(json) as JSONValue;
    if (ok) p.resolve(v ?? null);
    else p.reject(new HomaticError(((v as { code?: string })?.code ?? "EFAILED") as never));
    renderer.flush();
  },
  /** Subscription event for `rootId`. */
  event(rootId: number, subId: number, json: string) {
    try { roots.get(rootId)?.store.emit(subId, parse(json) as JSONValue); } catch (e) { reportError(rootId, e); }
    renderer.flush();
  },
  fire(timerId: number) {
    try { fireTimer(timerId); } catch (e) { host.log("error", `timer: ${e instanceof Error ? e.message : String(e)}`); }
    renderer.flush();
  },
  /** Debug info for the host's tests. */
  stats() { return JSON.stringify({ roots: roots.size, timers: timerCount(), pending: pending.size }); },
});

Object.defineProperty(globalThis, "__homatic", { value: api, writable: false, configurable: false, enumerable: false });
