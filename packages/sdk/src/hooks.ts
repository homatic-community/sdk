import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { toHomaticError, type HomaticError, type JSONValue, type RequestKind } from "./bridge.ts";
import { useRoot } from "./context.ts";
import type { HassEntity, Layout, Locale, Theme } from "./store.ts";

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

export type CallServiceForResponse = (domain: string, service: string, data?: Record<string, JSONValue>, target?: ServiceTarget) => Promise<JSONValue>;

/**
 * Like `useService`, but for services that answer with data (SDK 0.2.1): `todo.get_items`, `weather.get_forecasts`,
 * `calendar.get_events`, a media player's queue or search… Resolves with HA's `response` (keyed by entity id for
 * entity services). The same rules as `useService`: the service must be granted and every target readable, so a
 * plugin only learns about entities it may read. `EINVALID` when the service doesn't return a response.
 */
export function useServiceResponse(): CallServiceForResponse {
  const { bridge, rootId } = useRoot();
  return useCallback(async (domain, service, data = {}, target) => {
    const payload: Record<string, JSONValue> = { domain, service, data, returnResponse: true };
    if (target) payload.target = target as JSONValue;
    try {
      const r = await bridge.request(rootId, "service", payload);
      return ((r ?? {}) as { response?: JSONValue }).response ?? null;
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

/**
 * The card's width and the app window's size in points (SDK 0.2.1), for layouts that depend on space: a carousel
 * showing as many cards as fit, CSS `@media` rules in a config, hiding a value on narrow rows. Re-renders when
 * the size changes (rotation, iPad split view). Older apps report an iPhone-sized default.
 */
export function useLayout(): Layout {
  const { store } = useRoot();
  return useSyncExternalStore(store.subscribe, () => store.layout);
}

export interface UserMatch {
  /** The key or list item at the config path equal to the signed-in user's display name or id; null when none. */
  match: string | null;
  /** Whether the user is an administrator. */
  isAdmin: boolean;
}

/**
 * Which entry of the card's own config names the signed-in user (SDK 0.2.1): `configPath` points at a map
 * (`states`: its keys), a list of strings, or a string. The plugin learns only which of the user's own entries
 * matched, never the name, so per-user cards (state-switch `entity: user`, expander `show-button-users`) work
 * without exposing who is signed in. `data` is undefined while loading.
 */
export function useUserMatch(configPath: string | undefined | null): RequestState<UserMatch> {
  return useHostRequest("user.match", typeof configPath === "string" && configPath ? { configPath } : null);
}

export interface RequestState<T> {
  data: T | undefined;
  error: HomaticError | undefined;
  loading: boolean;
  refresh(): void;
}

/** One request of `kind`, re-sent when `payload` changes, on `refresh()`, and after a reconnect. */
function useHostRequest<T>(kind: RequestKind, payload: Record<string, JSONValue> | null): RequestState<T> {
  const { bridge, rootId, store } = useRoot();
  const epoch = useSyncExternalStore(store.subscribe, () => store.epoch);
  const key = payload ? JSON.stringify(payload) : "";
  const [tick, setTick] = useState(0);
  const [state, setState] = useState<{ data?: T; error?: HomaticError; loading: boolean }>({ loading: !!payload });
  useEffect(() => {
    if (!key) return;
    let live = true;
    setState((s) => ({ ...s, loading: true }));
    bridge.request(rootId, kind, JSON.parse(key)).then(
      (data) => { if (live) setState({ data: data as T, loading: false }); },
      (e) => { if (live) setState({ error: toHomaticError(e), loading: false }); },
    );
    return () => { live = false; };
  }, [bridge, rootId, kind, key, epoch, tick]);
  const refresh = useCallback(() => setTick((t) => t + 1), []);
  return { data: state.data, error: state.error, loading: state.loading, refresh };
}

/**
 * Sends a WebSocket message through an integration profile (see permissions.md → Integrations) and keeps the
 * result. Re-sent when `message` changes, on `refresh()`, and after a reconnect.
 */
export function useRequest<T = JSONValue>(profile: string, message: Record<string, JSONValue> | null): RequestState<T> {
  return useHostRequest<T>("ws", message ? { profile, message } : null);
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

// ---------------------------------------------------------------------------------------------------------------
// Data hooks (SDK 0.2). Times on the wire are epoch milliseconds, except forecast `datetime` and calendar
// `start`/`end`, which keep Home Assistant's strings (all-day dates have no instant).

/** A time window: the last `hours` (rolling, ends at the host's "now"), or `start`…`end` (`end` defaults to now). */
export interface TimeWindow {
  hours?: number;
  start?: number | string | Date;
  end?: number | string | Date;
}

const ms = (t: number | string | Date) => typeof t === "number" ? t : typeof t === "string" ? Date.parse(t) : t.getTime();

function windowPayload(w: TimeWindow, defaultHours: number): Record<string, JSONValue> {
  if (w.start !== undefined) {
    const p: Record<string, JSONValue> = { start: ms(w.start) };
    if (w.end !== undefined) p.end = ms(w.end);
    return p;
  }
  return { hours: w.hours ?? defaultHours };
}

const idList = (ids: string | readonly string[] | undefined | null) =>
  (typeof ids === "string" ? [ids] : [...(ids ?? [])]).filter((x) => typeof x === "string" && x.length > 0);

/** One recorded state. `v` is the numeric value (of `attribute` when one was asked for, else of the state). */
export interface HistoryPoint {
  /** Epoch ms of the change. */
  t: number;
  /** The state string. */
  s: string;
  v?: number;
  /** The raw value of the requested `attribute`. */
  a?: JSONValue;
}

export interface HistoryOptions extends TimeWindow {
  /** Track this attribute instead of the state (e.g. `current_temperature`). */
  attribute?: string;
  /** Downsample to at most this many points per entity (host side; default 200, max `LIMITS.maxHistoryPoints`). */
  maxPoints?: number;
}

function pointOf(e: HassEntity, attribute: string | undefined, now: number): HistoryPoint {
  const t = Date.parse(e.last_updated || e.last_changed) || now;
  const raw = attribute ? e.attributes[attribute] : e.state;
  const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
  const p: HistoryPoint = { t, s: e.state };
  if (Number.isFinite(n)) p.v = n;
  if (attribute) p.a = raw ?? null;
  return p;
}

/**
 * Recorded history of readable entities (needs `permissions.history`). The host downsamples to `maxPoints`.
 * A window without `end` stays live: later state changes of the entities are appended (and, with `hours`,
 * points older than the window dropped). Rejects with `EDENIED` (no permission, unreadable entity), `ELIMIT`
 * (window over 31 days, too many entities).
 */
export function useHistory(ids: string | readonly string[] | undefined | null, opts: HistoryOptions = {}): RequestState<Record<string, HistoryPoint[]>> {
  const { store } = useRoot();
  const list = idList(ids);
  const listKey = list.join(",");
  const payload: Record<string, JSONValue> | null = list.length ? { entity_ids: list, ...windowPayload(opts, 24) } : null;
  if (payload && opts.attribute) payload.attribute = opts.attribute;
  if (payload) payload.maxPoints = opts.maxPoints ?? 200;
  const req = useHostRequest<Record<string, HistoryPoint[]>>("history", payload);
  const live = opts.end === undefined;
  const [extra, setExtra] = useState<{ base: unknown; points: Record<string, HistoryPoint[]> }>({ base: undefined, points: {} });
  useEffect(() => {
    if (!live || !listKey) return;
    const ids = listKey.split(",");
    let prev = ids.map((id) => store.entities[id]);
    return store.subscribe(() => {
      const next = ids.map((id) => store.entities[id]);
      const add: [string, HistoryPoint][] = [];
      next.forEach((e, i) => { if (e && e !== prev[i]) add.push([ids[i], pointOf(e, opts.attribute, store.clock())]); });
      prev = next;
      if (!add.length) return;
      setExtra((x) => {
        const points = { ...x.points };
        for (const [id, p] of add) points[id] = [...(points[id] ?? []), p].slice(-500);
        return { base: x.base, points };
      });
    });
  }, [store, listKey, live, opts.attribute]);
  const hours = opts.start === undefined ? (opts.hours ?? 24) : undefined;
  const data = useMemo(() => {
    if (!req.data) return req.data;
    const added = extra.base === req.data ? extra.points : {};
    const cutoff = hours !== undefined ? store.clock() - hours * 3600_000 : -Infinity;
    const out: Record<string, HistoryPoint[]> = {};
    for (const [id, pts] of Object.entries(req.data)) {
      const merged = [...pts];
      for (const p of added[id] ?? []) {
        const last = merged[merged.length - 1];
        if (last && last.s === p.s && last.v === p.v && last.a === p.a) continue;
        merged.push(last && p.t < last.t ? { ...p, t: last.t } : p);
      }
      // Keep the last point before the cutoff: it is the state at the window's start.
      const first = merged.findIndex((p) => p.t >= cutoff);
      out[id] = first > 0 ? merged.slice(first - 1) : first < 0 ? merged.slice(-1) : merged;
    }
    return out;
  }, [req.data, extra, hours, store]);
  // New base data: earlier live points are already in it.
  useEffect(() => { setExtra({ base: req.data, points: {} }); }, [req.data]);
  return { ...req, data };
}

export type StatisticsPeriod = "5minute" | "hour" | "day" | "week" | "month";
export type StatisticsType = "mean" | "min" | "max" | "sum" | "state" | "change";

/** One long-term statistics bucket (`start`/`end` epoch ms). Measurements have mean/min/max, counters sum/state/change. */
export interface StatisticsRow {
  start: number;
  end: number;
  mean?: number;
  min?: number;
  max?: number;
  sum?: number;
  state?: number;
  change?: number;
}

export interface StatisticsOptions extends TimeWindow {
  period?: StatisticsPeriod;
  types?: StatisticsType[];
}

/**
 * Long-term statistics (the energy dashboard's data) of readable entities, needs `permissions.history`.
 * Default: hourly buckets of the last 24 hours. Rejects with `EDENIED`, `EINVALID` (unknown period/type),
 * `ELIMIT` (window over 31 days or more than `LIMITS.maxStatisticsRows` buckets).
 */
export function useStatistics(ids: string | readonly string[] | undefined | null, opts: StatisticsOptions = {}): RequestState<Record<string, StatisticsRow[]>> {
  const list = idList(ids);
  const payload: Record<string, JSONValue> | null = list.length ? { statistic_ids: list, period: opts.period ?? "hour", ...windowPayload(opts, 24) } : null;
  if (payload && opts.types) payload.types = opts.types;
  return useHostRequest("statistics", payload);
}

/** Who or what caused a logbook entry. People are never named. */
export interface LogbookCause {
  kind: "user" | "automation" | "script" | "service";
  /** The automation's or script's name. */
  name?: string;
}

export interface LogbookEntry {
  /** Epoch ms. */
  when: number;
  entity_id: string;
  state: string;
  cause?: LogbookCause;
}

/**
 * Logbook entries (state changes) of readable entities, oldest first; needs `permissions.history`.
 * Default window: the last 24 hours. Rejects with `EDENIED`, `ELIMIT`.
 */
export function useLogbook(ids: string | readonly string[] | undefined | null, opts: TimeWindow = {}): RequestState<LogbookEntry[]> {
  const list = idList(ids);
  return useHostRequest("logbook", list.length ? { entity_ids: list, ...windowPayload(opts, 24) } : null);
}

export type ForecastType = "daily" | "hourly" | "twice_daily";

/** One forecast entry, as Home Assistant's `weather/subscribe_forecast` sends it. */
export interface ForecastItem {
  /** ISO 8601 start of the entry. */
  datetime: string;
  condition?: string;
  temperature?: number;
  templow?: number;
  precipitation?: number;
  precipitation_probability?: number;
  humidity?: number;
  wind_speed?: number;
  wind_bearing?: number;
  cloud_coverage?: number;
  uv_index?: number;
  /** `twice_daily` only. */
  is_daytime?: boolean;
  apparent_temperature?: number;
  dew_point?: number;
  pressure?: number;
  wind_gust_speed?: number;
  ozone?: number;
  /** Anything else the weather integration adds is passed through as it is. */
  [key: string]: JSONValue | undefined;
}

export interface ForecastState {
  forecast: ForecastItem[] | undefined;
  error: HomaticError | undefined;
  loading: boolean;
}

/**
 * Live forecast of a readable `weather` entity. Updates arrive when HA has new data; the app re-subscribes after a
 * reconnect. `error`: `EDENIED` (unreadable entity), `EINVALID` (not a weather entity or unsupported `type`).
 */
export function useForecast(entityId: string | undefined | null, type: ForecastType = "daily"): ForecastState {
  const { bridge, rootId, store } = useRoot();
  const id = typeof entityId === "string" ? entityId : "";
  const [state, setState] = useState<{ key: string; forecast?: ForecastItem[]; error?: HomaticError }>({ key: "" });
  const key = id ? `${id}|${type}` : "";
  useEffect(() => {
    if (!key) return;
    let sub: number | undefined;
    let live = true;
    bridge.request(rootId, "forecast", { entity_id: id, type }).then((r) => {
      const sid = (r as { subscription?: number })?.subscription;
      if (typeof sid !== "number") return;
      if (!live) { void bridge.request(rootId, "unsubscribe", { subscription: sid }).catch(() => {}); return; }
      sub = sid;
      store.onEvent(sid, (d) => { if (live) setState({ key, forecast: Array.isArray(d) ? d as unknown as ForecastItem[] : [] }); });
    }, (e) => { if (live) setState({ key, error: toHomaticError(e) }); });
    return () => {
      live = false;
      if (sub !== undefined) {
        store.offEvent(sub);
        void bridge.request(rootId, "unsubscribe", { subscription: sub }).catch(() => {});
      }
    };
  }, [bridge, rootId, store, key]);
  const current = state.key === key ? state : { forecast: undefined, error: undefined };
  return { forecast: current.forecast, error: current.error, loading: !!key && !current.forecast && !current.error };
}

export interface TemplateState {
  /** The rendered text; updates whenever an entity the template reads changes. */
  result: string | undefined;
  error: HomaticError | undefined;
  loading: boolean;
}

/**
 * Renders a Home Assistant template (Jinja) **from the card's own config** at `configPath` (`name`,
 * `entities[2].secondary`), live. The plugin can't pass template text: it only points at the user's config,
 * like `ChildCard`, so a template reads only what the user wrote into it. `variables` are plain values the
 * template can use (`{{ config.entity }}`). Needs `permissions.templates`; counts as one subscription.
 * `error`: `EDENIED` (no permission), `EINVALID` (no template string at the path, or too long), `EFAILED`
 * (HA couldn't render it).
 */
export function useTemplate(configPath: string | undefined | null, opts: { variables?: Record<string, JSONValue> } = {}): TemplateState {
  const { bridge, rootId, store } = useRoot();
  const path = typeof configPath === "string" ? configPath : "";
  const vars = opts.variables ? JSON.stringify(opts.variables) : "";
  const [state, setState] = useState<{ key: string; result?: string; error?: HomaticError }>({ key: "" });
  const key = path ? `${path}|${vars}` : "";
  useEffect(() => {
    if (!key) return;
    let sub: number | undefined;
    let live = true;
    const payload: Record<string, JSONValue> = { configPath: path };
    if (vars) payload.variables = JSON.parse(vars) as JSONValue;
    bridge.request(rootId, "template", payload).then((r) => {
      const sid = (r as { subscription?: number })?.subscription;
      if (typeof sid !== "number") return;
      if (!live) { void bridge.request(rootId, "unsubscribe", { subscription: sid }).catch(() => {}); return; }
      sub = sid;
      store.onEvent(sid, (d) => {
        if (!live) return;
        const ev = (d ?? {}) as { result?: JSONValue; error?: JSONValue };
        setState(ev.error !== undefined && ev.error !== null
          ? { key, error: toHomaticError("EFAILED") }
          : { key, result: ev.result === null || ev.result === undefined ? "" : String(ev.result) });
      });
    }, (e) => { if (live) setState({ key, error: toHomaticError(e) }); });
    return () => {
      live = false;
      if (sub !== undefined) {
        store.offEvent(sub);
        void bridge.request(rootId, "unsubscribe", { subscription: sub }).catch(() => {});
      }
    };
  }, [bridge, rootId, store, key]);
  const current = state.key === key ? state : { result: undefined, error: undefined };
  return { result: current.result, error: current.error, loading: !!key && current.result === undefined && !current.error };
}

/** One calendar event. Timed events have ISO 8601 date-times, all-day events `YYYY-MM-DD` dates (end exclusive). */
export interface CalendarEvent {
  calendar: string;
  summary: string;
  start: string;
  end: string;
  allDay: boolean;
  location?: string;
  description?: string;
}

export interface CalendarOptions {
  /** Days from the start of today (default 7). */
  days?: number;
  start?: number | string | Date;
  end?: number | string | Date;
}

/**
 * Events of readable calendars, sorted by start. `calendar` is a sensitive domain: the manifest must list it in
 * `entities.sensitiveDomains`. Rejects with `EDENIED`, `ELIMIT` (window over 62 days).
 */
export function useCalendarEvents(ids: string | readonly string[] | undefined | null, opts: CalendarOptions = {}): RequestState<CalendarEvent[]> {
  const list = idList(ids);
  let payload: Record<string, JSONValue> | null = null;
  if (list.length) {
    payload = { entity_ids: list };
    if (opts.start !== undefined) { payload.start = ms(opts.start); if (opts.end !== undefined) payload.end = ms(opts.end); }
    else payload.days = opts.days ?? 7;
  }
  return useHostRequest("calendar", payload);
}

/**
 * A Lovelace action config (`tap_action`, `hold_action`…), usually straight from the card's config.
 * `toggle`, `more-info` act on `entity` (else the entity passed to `run`).
 */
export interface ActionConfig {
  action: "none" | "toggle" | "more-info" | "navigate" | "perform-action" | "call-service" | "url" | (string & {});
  entity?: string;
  navigation_path?: string;
  perform_action?: string;
  service?: string;
  data?: Record<string, JSONValue>;
  service_data?: Record<string, JSONValue>;
  target?: JSONValue;
  url_path?: string;
  confirmation?: boolean | { text?: string };
  [k: string]: JSONValue | undefined;
}

export type RunAction = (action: ActionConfig | Record<string, JSONValue> | undefined | null, entityId?: string) => Promise<void>;

/**
 * Returns `run(action, entity?)`, which performs a Lovelace action the way the app's own cards do: `toggle`
 * (readable entity, `<domain>.toggle` or `homeassistant.toggle` allowed), `perform-action`/`call-service` (same
 * rules as `useService`), `more-info` (the app's sheet, readable entity), `navigate` (an app path). `url` and
 * unknown actions reject with `EDENIED`/`EINVALID`; `none` and a missing config do nothing.
 */
export function useAction(): RunAction {
  const { bridge, rootId } = useRoot();
  return useCallback(async (action, entityId) => {
    if (!action || action.action === "none") return;
    const payload: Record<string, JSONValue> = { action: JSON.parse(JSON.stringify(action)) as JSONValue };
    if (entityId) payload.entity_id = entityId;
    try {
      await bridge.request(rootId, "action", payload);
    } catch (e) {
      throw toHomaticError(e);
    }
  }, [bridge, rootId]);
}

export interface Area {
  area_id: string;
  name: string;
  floor_id: string | null;
  icon: string | null;
  /** The card's readable entities in this area. */
  entities: string[];
}

export interface Floor {
  floor_id: string;
  name: string;
  level: number | null;
  icon: string | null;
}

export interface AreasData { areas: Area[]; floors: Floor[] }

/** Areas and floors holding at least one of the card's readable entities (others stay hidden). */
export function useAreas(): RequestState<AreasData> {
  return useHostRequest("areas", {});
}

export interface DeviceEntity {
  entity_id: string;
  /** The integration's registry key for the entity (`print_progress`, `tray`), or null. */
  translation_key: string | null;
  /** The integration that created it (`bambu_lab`, `mqtt`). */
  platform: string;
}

export interface DeviceInfo {
  id: string;
  name: string;
  manufacturer: string | null;
  model: string | null;
  /** Readable entities of the device (domains of `entities.devices`), sorted by entity id. */
  entities: DeviceEntity[];
}

/**
 * The Home Assistant device whose id the card config holds at `configPath` (SDK 0.2.4), e.g. `printer: <device
 * id>`. The path must be one of the manifest's `entities.devices.keys`; the entities listed are the device's
 * entities of `entities.devices.domains`, which the card may read. `EDENIED` for other paths, `EFAILED` when HA has
 * no such device. `data` is undefined while loading.
 */
export function useDevice(configPath: string | undefined | null): RequestState<DeviceInfo> {
  return useHostRequest("device", typeof configPath === "string" && configPath ? { configPath } : null);
}

export interface EntityFilter {
  domain?: string | readonly string[];
  /** `area_id`; loads the areas (`useAreas`) once. */
  area?: string;
  deviceClass?: string | readonly string[];
}

/**
 * The card's readable entities matching `filter`, sorted by entity id. Only filters what the card may already
 * see; to see every entity of a kind, the manifest asks for `entities.domains`.
 */
export function useEntities(filter: EntityFilter = {}): HassEntity[] {
  const { store } = useRoot();
  const entities = useSyncExternalStore(store.subscribe, () => store.entities);
  const areas = useHostRequest<AreasData>("areas", filter.area ? {} : null);
  const domains = filter.domain === undefined ? undefined : idList(filter.domain);
  const classes = filter.deviceClass === undefined ? undefined : idList(filter.deviceClass);
  const key = `${domains?.join(",") ?? "*"}|${classes?.join(",") ?? "*"}|${filter.area ?? "*"}`;
  return useMemo(() => {
    const inArea = filter.area ? new Set(areas.data?.areas.find((a) => a.area_id === filter.area)?.entities ?? []) : undefined;
    return Object.values(entities)
      .filter((e) => {
        if (domains && !domains.includes(e.entity_id.split(".")[0])) return false;
        if (classes && !classes.includes(String(e.attributes.device_class ?? ""))) return false;
        if (inArea && !inArea.has(e.entity_id)) return false;
        return true;
      })
      .sort((a, b) => a.entity_id < b.entity_id ? -1 : a.entity_id > b.entity_id ? 1 : 0);
  }, [entities, key, areas.data]);
}

/**
 * The current time (epoch ms), updated every `intervalMs` (at least 1000, default 60 000), aligned to whole
 * intervals so a minute clock flips on the minute.
 */
export function useNow(intervalMs = 60_000): number {
  const { store } = useRoot();
  const step = Math.max(1000, Number.isFinite(intervalMs) ? intervalMs : 60_000);
  const [now, setNow] = useState(() => store.clock());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const t = store.clock();
      timer = setTimeout(() => { setNow(store.clock()); schedule(); }, step - (t % step) || step);
    };
    setNow(store.clock());
    schedule();
    // A host (or test) clock jump shows at once.
    const off = store.subscribe(() => {
      const t = store.clock();
      setNow((n) => Math.floor(t / step) !== Math.floor(n / step) ? t : n);
    });
    return () => { clearTimeout(timer); off(); };
  }, [store, step]);
  return now;
}
