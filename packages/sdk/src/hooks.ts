import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { toHomaticError, type HomaticError, type JSONValue } from "./bridge.ts";
import { useRoot } from "./context.ts";
import type { HassEntity, Locale, Theme } from "./store.ts";

/** The card's Lovelace config, as written in the dashboard YAML. */
export function useConfig<T extends Record<string, JSONValue> = Record<string, JSONValue>>(): T {
  const { store } = useRoot();
  return useSyncExternalStore(store.subscribe, () => store.config) as T;
}

const placeholders = new Map<string, HassEntity>();
function placeholder(id: string): HassEntity {
  let p = placeholders.get(id);
  if (!p) {
    p = { entity_id: id, state: "unavailable", attributes: {}, last_changed: "", last_updated: "" };
    placeholders.set(id, p);
  }
  return p;
}

/**
 * Live state of one entity. Entities the card isn't allowed to see (and unknown ones) read as
 * `unavailable` with no attributes. `undefined` gives an `unavailable` placeholder too.
 */
export function useEntity(entityId: string | undefined | null): HassEntity {
  const { store } = useRoot();
  const id = typeof entityId === "string" ? entityId : "";
  return useSyncExternalStore(store.subscribe, () => store.entities[id] ?? placeholder(id));
}

export interface ServiceTarget { entity_id?: string | string[] }
export type CallService = (domain: string, service: string, data?: Record<string, JSONValue>, target?: ServiceTarget) => Promise<void>;

/**
 * Returns a function calling a Home Assistant service. It resolves when HA accepted the call and rejects with a
 * `HomaticError`: `EDENIED` (not in the manifest, or a target outside the card's entities), `EFAILED`, `EINVALID`.
 * The app shows its usual spinner and error toast for the card.
 */
export function useService(): CallService {
  const { bridge, rootId } = useRoot();
  return useCallback(async (domain, service, data = {}, target) => {
    const payload: Record<string, JSONValue> = { domain, service, data };
    if (target) payload.target = target as JSONValue;
    try {
      await bridge.request(rootId, "service", payload);
    } catch (e) {
      throw toHomaticError(e);
    }
  }, [bridge, rootId]);
}

/**
 * Small persistent key/value data, shared by every card of the plugin and kept per Home Assistant server.
 * Capped by the manifest's `permissions.storage` (bytes); writes over the cap reject with `ELIMIT`.
 */
export function useStorage<T extends JSONValue>(key: string, initial: T): [T, (value: T) => Promise<void>] {
  const { store, bridge, rootId } = useRoot();
  const storage = store.storage;
  const value = useSyncExternalStore(storage.subscribe, () => storage.data[key]) as T | undefined;
  const set = useCallback(async (v: T) => {
    const prev = storage.data[key] ?? null;
    storage.set(key, v);
    try {
      await bridge.request(rootId, "storage.set", { key, value: v });
    } catch (e) {
      storage.set(key, prev);
      throw toHomaticError(e);
    }
  }, [storage, bridge, rootId, key]);
  return [value === undefined ? initial : value, set];
}

/** The app's appearance. */
export function useTheme(): Theme {
  const { store } = useRoot();
  return useSyncExternalStore(store.subscribe, () => store.theme);
}

/** The app's language and clock format. Apps older than SDK 0.2 report `{ language: "en", uses24h: true }`. */
export function useLocale(): Locale {
  const { store } = useRoot();
  return useSyncExternalStore(store.subscribe, () => store.locale);
}

export interface RequestState<T> {
  data: T | undefined;
  error: HomaticError | undefined;
  loading: boolean;
  refresh(): void;
}

/**
 * Sends a WebSocket message through an integration profile (see permissions.md → Integrations) and keeps the
 * result. Re-sent when `message` changes, on `refresh()`, and after a reconnect.
 */
export function useRequest<T = JSONValue>(profile: string, message: Record<string, JSONValue> | null): RequestState<T> {
  const { bridge, rootId, store } = useRoot();
  const epoch = useSyncExternalStore(store.subscribe, () => store.epoch);
  const key = message ? JSON.stringify(message) : "";
  const [tick, setTick] = useState(0);
  const [state, setState] = useState<{ data?: T; error?: HomaticError; loading: boolean }>({ loading: !!message });
  useEffect(() => {
    if (!key) return;
    let live = true;
    setState((s) => ({ ...s, loading: true }));
    bridge.request(rootId, "ws", { profile, message: JSON.parse(key) }).then(
      (data) => { if (live) setState({ data: data as T, loading: false }); },
      (e) => { if (live) setState({ error: toHomaticError(e), loading: false }); },
    );
    return () => { live = false; };
  }, [bridge, rootId, profile, key, epoch, tick]);
  const refresh = useCallback(() => setTick((t) => t + 1), []);
  return { data: state.data, error: state.error, loading: state.loading, refresh };
}

/**
 * Subscribes to a Home Assistant event through an integration profile. Released when the card goes away; the
 * app re-establishes it after a reconnect. `handler` may change between renders.
 */
export function useSubscription(profile: string, eventType: string, handler: (data: JSONValue) => void): void {
  const { bridge, rootId, store } = useRoot();
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    let sub: number | undefined;
    let live = true;
    bridge.request(rootId, "subscribe", { profile, eventType }).then((r) => {
      const id = (r as { subscription?: number })?.subscription;
      if (typeof id !== "number") return;
      if (!live) { void bridge.request(rootId, "unsubscribe", { subscription: id }).catch(() => {}); return; }
      sub = id;
      store.onEvent(id, (d) => ref.current(d));
    }, (e) => bridge.log("warn", `subscribe ${profile}/${eventType}: ${toHomaticError(e).code}`));
    return () => {
      live = false;
      if (sub !== undefined) {
        store.offEvent(sub);
        void bridge.request(rootId, "unsubscribe", { subscription: sub }).catch(() => {});
      }
    };
  }, [bridge, rootId, store, profile, eventType]);
}

export interface IntegrationApi {
  /** `POST /api/<path>` on the connected HA, if the profile allows this path and body. */
  post<T = JSONValue>(path: string, body: Record<string, JSONValue>): Promise<T>;
}

/** REST calls to an integration through its profile. */
export function useApi(profile: string): IntegrationApi {
  const { bridge, rootId } = useRoot();
  return useMemo(() => ({
    async post<T>(path: string, body: Record<string, JSONValue>) {
      try {
        return (await bridge.request(rootId, "rest", { profile, method: "POST", path, body })) as T;
      } catch (e) {
        throw toHomaticError(e);
      }
    },
  }), [bridge, rootId, profile]);
}
