import { createElement, type ComponentType } from "react";
import { createRenderer, isCallbackRef } from "@homatic/renderer";
import { LIMITS, type Layout, type ActionConfig, type Area, type CalendarEvent, type Floor, type ForecastItem, type HassEntity, type HistoryPoint, type HostBridge, type JSONValue, type LogbookEntry, type RequestKind, type StatisticsPeriod, type StatisticsRow } from "@homatic/sdk";
import { HomaticError, RootContext, RootStore, SharedStorage } from "@homatic/sdk/internal";
import { OpTree, SchemaError, applyChildOverrides, checkProps, childCardConfig, childRowConfig, isColor, resolveConfigPath, serialize, textOf, type TreeNode } from "./tree.ts";
import { MOCK_NOW, startOfDay } from "./mock/core.ts";
import { renderMockTemplate } from "./template.ts";
import type { CalendarFixture, ForecastFixture, HistoryFixture, LogbookFixture, StatisticsFixture } from "./mock/data.ts";

export { OpTree, SchemaError, applyChildOverrides, checkProps, childCardConfig, childRowConfig, isColor, resolveConfigPath, serialize, textOf, type TreeNode };
export { mock } from "./mock/index.ts";
export { renderMockTemplate };
export type * from "./mock/index.ts";

/** Domains the app treats as sensitive: readable only when the manifest lists them in `entities.sensitiveDomains`. */
export const SENSITIVE_DOMAINS = ["lock", "alarm_control_panel", "camera", "person", "device_tracker", "cover", "siren", "calendar"] as const;
const SENSITIVE_COVERS = ["garage", "gate", "door"];

/** The parts of a plugin manifest's `permissions` the mock enforces (a whole manifest.json can be passed). */
export interface MockPermissions {
  services?: string[];
  storage?: number;
  integrations?: string[];
  /** `history`, `statistics` and `logbook` requests. */
  history?: boolean;
  /** Config keys whose `domain.service` strings are also allowed (like the app: never homeassistant.*, notify.*, …). */
  servicesFromConfig?: { keys: string[] };
  /** `useTemplate`: render templates from the card config. */
  templates?: boolean;
  /** `RadarMap` (the app loads RainViewer tiles). */
  weatherRadar?: boolean;
  entities?: {
    fromConfig?: boolean;
    configKeys?: string[];
    extra?: string[];
    sensitiveDomains?: string[];
    /** Config paths holding entity id prefixes and the domains they grant (SDK 0.2.3). */
    prefixes?: { keys: string[]; domains: string[] };
    /** Config paths holding device ids and the domains of their entities that become readable (SDK 0.2.4). */
    devices?: { keys: string[]; domains: string[] };
    /** Every entity of these domains (optionally one device class) is readable. */
    domains?: { domain: string; deviceClass?: string }[];
  };
}

/** One `useAction` run that the app would perform. */
export interface ActionRun { action: ActionConfig; entity?: string }

/** An area fixture (`floor_id`/`icon` default to null). */
export interface MockArea { area_id: string; name: string; floor_id?: string | null; icon?: string | null; entities: string[] }

/** A device registry fixture for `useDevice` / `entities.devices`: its entities as ids or with registry data. */
export interface MockDevice {
  id: string;
  name: string;
  manufacturer?: string | null;
  model?: string | null;
  entities: (string | { entity_id: string; translation_key?: string | null; platform?: string })[];
}

/** A fake integration behind a profile name (what the app's integration profiles reach in Home Assistant). */
export interface MockIntegration {
  ws?(message: Record<string, JSONValue>): JSONValue | Promise<JSONValue>;
  rest?(method: string, path: string, body: Record<string, JSONValue>): JSONValue | Promise<JSONValue>;
  /** Fixture entities this profile makes readable beyond the config grants (the app decides per profile). */
  readable?: string[];
}

export interface RenderOptions {
  config?: Record<string, JSONValue>;
  /** entity_id → state string or a partial entity. */
  entities?: Record<string, string | Partial<HassEntity>>;
  /**
   * The plugin's manifest: `permissions.services`, `storage`, `integrations`, `history`, `entities.sensitiveDomains`
   * and `entities.domains` are enforced like the app does. Entities: with `permissions.entities`, only
   * the fixture entities named in the config, in `extra` or matched by `domains` are readable, plus those a listed
   * integration profile makes readable (`scheduler`: `switch.schedule_*`; others: their mock's `readable`).
   * Sensitive domains always need their grant.
   */
  manifest?: { permissions?: MockPermissions };
  storage?: Record<string, JSONValue>;
  theme?: { colorScheme: "light" | "dark" };
  locale?: { language: string; uses24h: boolean };
  integrations?: Record<string, MockIntegration>;
  /** `useServiceResponse` answers: `"domain.service"` → the response, or a function of the call. */
  serviceResponses?: Record<string, JSONValue | ((call: ServiceCall) => JSONValue)>;
  /** Make every service call fail with this code. */
  serviceError?: "EFAILED" | "EDENIED";
  /** `useHistory` data: entity_id → points, or a generator like `mock.history.auto`. */
  history?: Record<string, HistoryPoint[]> | HistoryFixture;
  /** `useStatistics` data: statistic id → rows, or a generator like `mock.statistics`. */
  statistics?: Record<string, StatisticsRow[]> | StatisticsFixture;
  /** `useLogbook` data: entity_id → entries, or a generator like `mock.logbook`. */
  logbook?: Record<string, LogbookEntry[]> | LogbookFixture;
  /** `useForecast` data: entity_id → items per type, or a generator like `mock.forecast`. */
  forecasts?: Record<string, Partial<Record<"daily" | "hourly" | "twice_daily", ForecastItem[]>>> | ForecastFixture;
  /** `useCalendarEvents` data: calendar entity_id → events, or a generator like `mock.calendar.events`. */
  calendars?: Record<string, CalendarEvent[]> | CalendarFixture;
  /** `useAreas` data (filtered to readable entities like the app does). */
  areas?: MockArea[];
  floors?: Floor[];
  /** The device registry for `useDevice` and `entities.devices` grants. */
  devices?: MockDevice[];
  /** The host's "now" (epoch ms or Date) for `useNow` and relative windows; default `mock.NOW`. `"live"`: the real clock. */
  now?: number | Date | "live";
  /**
   * `useTemplate` results: template text → rendered text, or a function. Without a match the mock renders a Jinja
   * subset itself (`renderMockTemplate`), reading every fixture entity like HA would.
   */
  templates?: Record<string, string> | ((template: string, variables: Record<string, JSONValue>) => string | undefined);
  /** `useLayout`: the card's width and the screen size in points (default: an iPhone, 358 wide card in 390×844). */
  layout?: Partial<Layout>;
  /** The signed-in user for `useUserMatch` (default `{ id: "u1", name: "Anna", isAdmin: true }`). */
  user?: { id?: string; name?: string; isAdmin?: boolean };
  /** What the app would show for a `ChildCard` at a config path (see `Rendered.childCard`). */
  childCards?: Record<string, string>;
  /** Called after every commit the tree accepted, and once with the error when one is rejected (storybook). */
  onCommit?(tree: OpTree, error?: unknown): void;
}

export interface ServiceCall { domain: string; service: string; data: Record<string, JSONValue>; target?: JSONValue }

export interface Rendered {
  tree: OpTree;
  /** Every node of `type`, in tree order. */
  findAll(type: string): TreeNode[];
  find(type: string, predicate?: (n: TreeNode) => boolean): TreeNode;
  /** The node whose text is `text` (else the first one containing it). */
  getByText(text: string): TreeNode;
  text(n?: TreeNode): string;
  toString(): string;
  /** Taps a Button. */
  press(n: TreeNode): Promise<void>;
  /** Flips a Toggle to `value`. */
  toggle(n: TreeNode, value: boolean): Promise<void>;
  /** Drags a Slider to `value`: `onChange`, then `onEnd` (unless `{end: false}`). */
  slide(n: TreeNode, value: number, opts?: { end?: boolean }): Promise<void>;
  /** Picks `value` in a Picker or DatePicker (`onChange`). */
  pick(n: TreeNode, value: JSONValue): Promise<void>;
  /** Types into a TextField (`onChange` with the whole text), then `onSubmit` with `{submit: true}`. */
  type(n: TreeNode, text: string, opts?: { submit?: boolean }): Promise<void>;
  longPress(n: TreeNode): Promise<void>;
  doubleTap(n: TreeNode): Promise<void>;
  /** Finger down on a Pressable (`onPressStart`). */
  pressStart(n: TreeNode): Promise<void>;
  /** Finger up (`onPressEnd`). */
  pressEnd(n: TreeNode): Promise<void>;
  /** Drags over a Pressable through `points` (0–1 of its size): `onDragLocation` with `changed`, the last with `ended`. */
  drag(n: TreeNode, points: readonly (readonly [number, number])[]): Promise<void>;
  /** One `onDragLocation` event (the storybook's pointer drags). */
  dragAt(n: TreeNode, x: number, y: number, phase: "changed" | "ended"): Promise<void>;
  /** Taps a Pressable at `x`,`y` (0–1 of its size; `onTapLocation`). */
  tapAt(n: TreeNode, x: number, y: number): Promise<void>;
  swipe(n: TreeNode, direction: "left" | "right" | "up" | "down"): Promise<void>;
  /** Drags a Pager onto page `index` (`onIndexChange`), like a finger swipe settling there. */
  page(n: TreeNode, index: number): Promise<void>;
  /** Scrubs/taps a Chart point (`onSelect`). */
  select(n: TreeNode, point: { series: number; index: number }): Promise<void>;
  /** Dismisses a Modal the way a swipe-down would (`onDismiss`). */
  dismiss(n: TreeNode): Promise<void>;
  /** Moves the host clock (`useNow`, relative windows) by `ms`. */
  advance(ms: number): Promise<void>;
  /** The config subtree a ChildCard node shows and what the app renders for it (the `childCards` fixture); `dropped`: overrides the app refuses. */
  childCard(n: TreeNode): { path: string; card: Record<string, JSONValue>; text: string; dropped: string[] };
  setEntity(id: string, e: string | Partial<HassEntity>): Promise<void>;
  /** Resizes the card / screen (`useLayout`), like rotating the phone or a wider dashboard column. */
  setLayout(l: Partial<Layout>): Promise<void>;
  /** Delivers an event to subscriptions of `profile`/`eventType`. */
  emit(profile: string, eventType: string, data: JSONValue): Promise<void>;
  /** Lets pending promises and effects run. */
  settle(): Promise<void>;
  unmount(): void;
  calls: ServiceCall[];
  /** Every `useAction` run the app accepted (toggle and perform-action also land in `calls`). */
  actions: ActionRun[];
  requests: { kind: RequestKind; payload: JSONValue }[];
  storage: SharedStorage;
  subscriptions(): number;
  callbackCount(): number;
}

function toEntity(id: string, e: string | Partial<HassEntity>): HassEntity {
  const base: HassEntity = { entity_id: id, state: "unknown", attributes: {}, last_changed: "", last_updated: "" };
  return typeof e === "string" ? { ...base, state: e } : { ...base, ...e, entity_id: id };
}

const PERIOD_SECONDS: Record<string, number> = { "5minute": 300, hour: 3600, day: 86400, week: 604800, month: 2592000 };
const STAT_TYPES = ["mean", "min", "max", "sum", "state", "change"];
const DEFAULT_LAYOUT: Layout = { width: 358, viewportWidth: 390, viewportHeight: 844 };

const DEFAULT_CONFIG_KEYS = ["entity", "entities[]", "entities[].entity", "*.entity"];

// The app's service rules (PluginCapabilities.swift).
const NEVER_GRANTED = ["homeassistant.", "hassio.", "shell_command.", "rest_command.", "pyscript.", "recorder.", "system_log."];
const NEVER_FROM_CONFIG = [...NEVER_GRANTED, "notify.", "persistent_notification."];
const NEVER_FROM_CONFIG_EXACT = ["script.turn_on", "automation.trigger", "automation.turn_on"];

/** Strings at a manifest config path (`a.b`, `list[]`, `*`), like the app's scan. */
function scanStrings(config: JSONValue, path: string): string[] {
  let cur: JSONValue[] = [config];
  for (const seg of path.split(".")) {
    const list = seg.endsWith("[]");
    const key = list ? seg.slice(0, -2) : seg;
    const next: JSONValue[] = [];
    for (const c of cur) {
      if (!c || typeof c !== "object" || Array.isArray(c)) continue;
      const values = key === "*" ? Object.values(c) : Object.hasOwn(c, key) ? [c[key]] : [];
      for (const v of values) if (list) { if (Array.isArray(v)) next.push(...v); } else next.push(v);
    }
    cur = next;
  }
  return cur.flatMap((v) => typeof v === "string" ? [v] : Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
}

/**
 * An entity id prefix from the config at `entities.prefixes.keys`, the way the app reads it: `jk_bms` or
 * `sensor.jk_bms` (that domain only), at least 4 characters, lowercase letters, digits and `_`.
 * Returns undefined for anything else (the value grants nothing).
 */
export function parseEntityPrefix(value: string): { domain?: string; prefix: string } | undefined {
  const m = /^(?:([a-z_][a-z0-9_]*)\.)?([a-z0-9_]{4,200})$/.exec(value.trim());
  if (!m) return undefined;
  return { domain: m[1], prefix: m[2]!.endsWith("_") ? m[2]! : `${m[2]}_` };
}

const FORECAST_TYPES = ["daily", "hourly", "twice_daily"];

/** Evenly spaced points, first and last kept (the app downsamples the same way). */
export function downsample<T>(points: T[], max: number): T[] {
  if (points.length <= max) return points;
  return Array.from({ length: max }, (_, i) => points[Math.round(i * (points.length - 1) / (max - 1))]);
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

/** Renders a plugin component against a mock host. */
export async function render(Component: ComponentType, opts: RenderOptions = {}): Promise<Rendered> {
  const tree = new OpTree();
  const errors: unknown[] = [];
  const renderer = createRenderer({
    commit(_r, ops) {
      // A rejected batch is the app's error state: the card stays broken, like there.
      if (errors.length) return;
      try { tree.apply(ops); checkModals(); checkHostMedia(); opts.onCommit?.(tree); } catch (e) { errors.push(e); opts.onCommit?.(tree, e); }
    },
    onError(_r, e) { errors.push(e); opts.onCommit?.(tree, e); },
  });
  // Like the app, a Modal may only open while handling a user interaction (until the UI settles again).
  let gesture = false;
  let presented = new Set<number>();
  function checkModals() {
    const now = new Set(walk(tree.root, []).filter((n) => n.type === "Modal" && n.props.presented === true).map((n) => n.id));
    for (const id of now) if (!presented.has(id) && !gesture) throw new SchemaError("Modal: presented only right after a user interaction");
    presented = now;
  }
  // Like the app: a RadarMap needs `weatherRadar`, a Frigate image an event the `frigate` profile returned to
  // this card (the app shows a placeholder; the mock fails so tests catch it).
  const frigateEvents = new Set<string>();
  function checkHostMedia() {
    if (!opts.manifest?.permissions) return;
    for (const n of walk(tree.root, [])) {
      if (n.type === "RadarMap" && !opts.manifest.permissions.weatherRadar) throw new SchemaError("RadarMap: needs permissions.weatherRadar");
      const ev = n.type === "Image" ? n.props.frigateEvent : undefined;
      if (typeof ev === "string" && !frigateEvents.has(ev)) throw new SchemaError(`Image: frigateEvent ${ev} was not returned by the frigate profile`);
    }
  }
  const storage = new SharedStorage({ ...(opts.storage ?? {}) });
  const store = new RootStore(storage);
  const calls: ServiceCall[] = [];
  const requests: { kind: RequestKind; payload: JSONValue }[] = [];
  const subs = new Map<number, { profile: string; eventType: string }>();
  const templateSubs = new Map<number, { template: string; variables: Record<string, JSONValue> }>();
  let nextSub = 1;
  const perms = opts.manifest?.permissions;
  const actions: ActionRun[] = [];
  let now = opts.now === "live" ? undefined : opts.now instanceof Date ? opts.now.getTime() : (opts.now ?? MOCK_NOW);
  store.clock = () => now ?? Date.now();

  // What the app would let this card read.
  const config = opts.config ?? {};
  // Like the app: only entity ids at the manifest's `configKeys` (or the default paths) count, nowhere else.
  const configRefs = new Set((perms?.entities?.configKeys ?? DEFAULT_CONFIG_KEYS).flatMap((k) => scanStrings(config, k)));
  // Services the app grants this card: the manifest's (minus never-granted domains) and, with
  // `servicesFromConfig`, service names the config holds at those keys.
  const granted = new Set((perms?.services ?? []).filter((x) => !NEVER_GRANTED.some((p) => x.startsWith(p))));
  for (const k of perms?.servicesFromConfig?.keys ?? []) {
    for (const x of scanStrings(config, k)) {
      if (!/^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/.test(x) || NEVER_FROM_CONFIG.some((p) => x.startsWith(p)) || NEVER_FROM_CONFIG_EXACT.includes(x)) continue;
      const d = x.split(".")[0];
      if (((SENSITIVE_DOMAINS as readonly string[]).includes(d)) && !(perms?.services ?? []).includes(x)) continue;
      granted.add(x);
    }
  }
  // Entity id prefixes at `entities.prefixes.keys` (never sensitive domains, like the app).
  const prefixGrants = (perms?.entities?.prefixes?.keys ?? []).flatMap((k) => scanStrings(config, k)).flatMap((v) => {
    const p = parseEntityPrefix(v);
    const allowed = (perms?.entities?.prefixes?.domains ?? []).filter((d) => !(SENSITIVE_DOMAINS as readonly string[]).includes(d));
    if (!p) return [];
    return (p.domain ? allowed.filter((d) => d === p.domain) : allowed).map((d) => `${d}.${p.prefix}`);
  });
  // Entities of the devices whose ids the config holds at `entities.devices.keys` (never sensitive domains).
  const deviceIds = new Set((perms?.entities?.devices?.keys ?? []).flatMap((k) => scanStrings(config, k)));
  const deviceDomains = (perms?.entities?.devices?.domains ?? []).filter((d) => !(SENSITIVE_DOMAINS as readonly string[]).includes(d));
  const deviceEntities = (d: MockDevice) => d.entities.map((e) => typeof e === "string" ? { entity_id: e } : e);
  const deviceGrants = new Set((opts.devices ?? []).filter((d) => deviceIds.has(d.id))
    .flatMap((d) => deviceEntities(d).map((e) => e.entity_id)).filter((id) => deviceDomains.includes(id.split(".")[0])));
  const strict = !!perms?.entities;
  const profileReadable = (id: string) => (perms?.integrations ?? []).some((name) =>
    (name === "scheduler" && id.startsWith("switch.schedule_")) || (opts.integrations?.[name]?.readable ?? []).includes(id));
  function grantable(e: HassEntity): boolean {
    const domain = e.entity_id.split(".")[0];
    const sensitive = (SENSITIVE_DOMAINS as readonly string[]).includes(domain)
      && (domain !== "cover" || SENSITIVE_COVERS.includes(String(e.attributes.device_class ?? "")));
    if (perms && sensitive && !(perms.entities?.sensitiveDomains ?? []).includes(domain)) return false;
    if (!strict) return true;
    const ent = perms!.entities!;
    if (ent.fromConfig && configRefs.has(e.entity_id)) return true;
    if ((ent.extra ?? []).includes(e.entity_id) || profileReadable(e.entity_id)) return true;
    if (prefixGrants.some((p) => e.entity_id.startsWith(p) && e.entity_id.length > p.length)) return true;
    if (deviceGrants.has(e.entity_id)) return true;
    return (ent.domains ?? []).some((g) => g.domain === domain && !(SENSITIVE_DOMAINS as readonly string[]).includes(domain)
      && (g.deviceClass === undefined || g.deviceClass === e.attributes.device_class));
  }
  const readable = (id: JSONValue) => typeof id === "string" && !!store.entities[id];
  const fail = (code: "EDENIED" | "EINVALID" | "ELIMIT"): never => { throw new HomaticError(code); };
  const ids = (v: JSONValue, max: number) => {
    if (!Array.isArray(v) || !v.length || !v.every((x) => typeof x === "string")) fail("EINVALID");
    if ((v as string[]).length > max) fail("ELIMIT");
    for (const id of v as string[]) if (!readable(id)) fail("EDENIED");
    return v as string[];
  };
  /** `{hours}` or `{start, end?}` → [start, end] epoch ms, at most `maxDays`. */
  function windowOf(p: Record<string, JSONValue>, maxDays: number): [number, number] {
    const t = store.clock();
    let start: number, end: number;
    if (p.start !== undefined) {
      if (typeof p.start !== "number" || (p.end !== undefined && typeof p.end !== "number")) fail("EINVALID");
      start = p.start as number; end = (p.end as number | undefined) ?? t;
    } else if (typeof p.hours === "number" && p.hours > 0) {
      end = t; start = t - p.hours * 3_600_000;
    } else if (typeof p.days === "number" && p.days > 0) {
      start = startOfDay(t); end = start + p.days * 86_400_000;
    } else return fail("EINVALID");
    if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) fail("EINVALID");
    if (end - start > maxDays * 86_400_000) fail("ELIMIT");
    return [start, end];
  }
  function fixture<R, Q>(fx: Record<string, R> | ((id: string, q: Q, e: HassEntity | undefined) => R | undefined) | undefined, id: string, q: Q): R | undefined {
    if (typeof fx === "function") return fx(id, q, store.entities[id]);
    return fx?.[id];
  }
  const requireHistory = () => { if (perms && !perms.history) fail("EDENIED"); };
  const historyOf = (id: string, start: number, end: number, attribute?: string): HistoryPoint[] => {
    const pts = fixture(opts.history, id, { start, end, attribute }) ?? [];
    if (typeof opts.history === "function") return pts;
    // Recorded points: the window, plus the state at its start.
    const before = pts.filter((x) => x.t <= start).at(-1);
    return [...(before ? [{ ...before, t: start }] : []), ...pts.filter((x) => x.t > start && x.t <= end)];
  };
  const subscribe = (profile: string, eventType: string) => {
    if (subs.size >= LIMITS.maxSubscriptions) fail("ELIMIT");
    const id = nextSub++;
    subs.set(id, { profile, eventType });
    return id;
  };
  function service(name: string, data: Record<string, JSONValue>, target: JSONValue | undefined) {
    if (!/^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/.test(name)) fail("EINVALID");
    if (perms && !granted.has(name)) fail("EDENIED");
    if (opts.serviceError) throw new HomaticError(opts.serviceError);
    const [domain, svc] = name.split(".");
    calls.push({ domain, service: svc, data, target });
  }

  const bridge: HostBridge = {
    async request(_rootId, kind, payload) {
      requests.push({ kind, payload });
      const p = (payload ?? {}) as Record<string, JSONValue>;
      const profileAllowed = (name: JSONValue) => !perms || (perms.integrations ?? []).includes(String(name));
      switch (kind) {
        case "service": {
          const name = `${p.domain}.${p.service}`;
          if (perms && !granted.has(name)) throw new HomaticError("EDENIED");
          if (opts.serviceError) throw new HomaticError(opts.serviceError);
          // Targets must be readable, like the app checks.
          const t = p.target as Record<string, JSONValue> | undefined;
          const tid = t?.entity_id;
          if (perms && [tid].flat().some((x) => x !== undefined && !readable(x as JSONValue))) throw new HomaticError("EDENIED");
          // Area/floor/label targets are denied; a device target only for a device granted by `entities.devices`.
          if (perms) {
            for (const o of [p.data, p.target]) {
              if (!o || typeof o !== "object" || Array.isArray(o)) continue;
              const r = o as Record<string, JSONValue>;
              if (r.area_id !== undefined || r.floor_id !== undefined || r.label_id !== undefined) throw new HomaticError("EDENIED");
              if (r.device_id !== undefined && [r.device_id].flat().some((d) => typeof d !== "string" || !deviceIds.has(d))) throw new HomaticError("EDENIED");
            }
          }
          const call: ServiceCall = { domain: String(p.domain), service: String(p.service), data: (p.data ?? {}) as Record<string, JSONValue>, target: p.target };
          calls.push(call);
          if (p.returnResponse === true) {
            const fx = opts.serviceResponses?.[`${call.domain}.${call.service}`];
            if (fx === undefined) throw new HomaticError("EINVALID");
            const response = typeof fx === "function" ? fx(call) : fx;
            // Like the app: an answer over the batch size is refused.
            if (new TextEncoder().encode(JSON.stringify(response)).length > LIMITS.maxBatchBytes) throw new HomaticError("ELIMIT");
            return { response } as JSONValue;
          }
          return null;
        }
        case "storage.set": {
          const cap = perms?.storage ?? Infinity;
          const next = { ...storage.data };
          if (p.value === null) delete next[String(p.key)]; else next[String(p.key)] = p.value;
          if (JSON.stringify(next).length > cap) throw new HomaticError("ELIMIT");
          return null;
        }
        case "ws": {
          const i = opts.integrations?.[String(p.profile)];
          if (!i?.ws || !profileAllowed(p.profile)) throw new HomaticError("EDENIED");
          const m = p.message as Record<string, JSONValue>;
          const res = await i.ws(m);
          if (p.profile === "frigate" && m?.type === "frigate/events/get" && Array.isArray(res)) {
            for (const e of res) if (e && typeof e === "object" && !Array.isArray(e) && typeof e.id === "string") frigateEvents.add(`${String(m.instance_id)}/${e.id}`);
          }
          return res;
        }
        case "rest": {
          const i = opts.integrations?.[String(p.profile)];
          if (!i?.rest || !profileAllowed(p.profile)) throw new HomaticError("EDENIED");
          return await i.rest(String(p.method), String(p.path), p.body as Record<string, JSONValue>);
        }
        case "subscribe": {
          if (!opts.integrations?.[String(p.profile)] || !profileAllowed(p.profile)) throw new HomaticError("EDENIED");
          return { subscription: subscribe(String(p.profile), String(p.eventType)) };
        }
        case "unsubscribe":
          subs.delete(Number(p.subscription));
          templateSubs.delete(Number(p.subscription));
          return null;
        case "history": {
          requireHistory();
          const list = ids(p.entity_ids, LIMITS.maxHistoryEntities);
          const [start, end] = windowOf(p, LIMITS.maxHistoryDays);
          if (p.attribute !== undefined && typeof p.attribute !== "string") fail("EINVALID");
          if (p.maxPoints !== undefined && (typeof p.maxPoints !== "number" || p.maxPoints < 2)) fail("EINVALID");
          const max = Math.min(Number(p.maxPoints ?? 200), LIMITS.maxHistoryPoints);
          const out: Record<string, JSONValue> = {};
          for (const id of list) out[id] = downsample(historyOf(id, start, end, p.attribute as string | undefined), max) as unknown as JSONValue;
          return out;
        }
        case "statistics": {
          requireHistory();
          const list = ids(p.statistic_ids, LIMITS.maxHistoryEntities);
          const period = (p.period ?? "hour") as StatisticsPeriod;
          const step = PERIOD_SECONDS[period];
          if (!step) fail("EINVALID");
          const types = p.types as string[] | undefined;
          if (types !== undefined && (!Array.isArray(types) || !types.every((t) => STAT_TYPES.includes(t)))) fail("EINVALID");
          const [start, end] = windowOf(p, LIMITS.maxHistoryDays);
          if ((end - start) / 1000 / step > LIMITS.maxStatisticsRows) fail("ELIMIT");
          const out: Record<string, JSONValue> = {};
          for (const id of list) {
            const rows = (fixture(opts.statistics, id, { start, end, period }) ?? []).filter((r) => r.end > start && r.start < end);
            out[id] = rows.map((r) => types ? Object.fromEntries(Object.entries(r).filter(([k]) => k === "start" || k === "end" || types.includes(k))) : r) as unknown as JSONValue;
          }
          return out;
        }
        case "logbook": {
          requireHistory();
          const list = ids(p.entity_ids, LIMITS.maxHistoryEntities);
          const [start, end] = windowOf(p, LIMITS.maxHistoryDays);
          const all = list.flatMap((id) => fixture(opts.logbook, id, { start, end }) ?? []).filter((x) => x.when >= start && x.when <= end);
          all.sort((a, b) => a.when - b.when);
          return all.slice(-LIMITS.maxLogbookEntries) as unknown as JSONValue;
        }
        case "forecast": {
          const id = p.entity_id;
          if (typeof id !== "string" || !id.startsWith("weather.") || !FORECAST_TYPES.includes(String(p.type))) fail("EINVALID");
          if (!readable(id)) fail("EDENIED");
          const type = p.type as "daily" | "hourly" | "twice_daily";
          const fx = opts.forecasts;
          const items = (typeof fx === "function" ? fx(id as string, { type, now: store.clock() }, store.entities[id as string]) : fx?.[id as string]?.[type]) ?? [];
          const sid = subscribe("forecast", `${id}|${type}`);
          // Like HA, the current forecast follows the subscription right away.
          setTimeout(() => { if (subs.has(sid)) { store.emit(sid, items as unknown as JSONValue); renderer.flush(); } }, 0);
          return { subscription: sid };
        }
        case "template": {
          if (perms && !perms.templates) fail("EDENIED");
          if (typeof p.configPath !== "string") fail("EINVALID");
          const template = resolveConfigPath(config, p.configPath as string);
          if (typeof template !== "string" || template.length > LIMITS.maxTemplateLength) fail("EINVALID");
          const variables = (p.variables ?? {}) as Record<string, JSONValue>;
          if (typeof variables !== "object" || Array.isArray(variables)) fail("EINVALID");
          const sid = subscribe("template", p.configPath as string);
          templateSubs.set(sid, { template: template as string, variables });
          setTimeout(() => { if (subs.has(sid)) { emitTemplate(sid); renderer.flush(); } }, 0);
          return { subscription: sid };
        }
        case "user.match": {
          if (typeof p.configPath !== "string") fail("EINVALID");
          const v = resolveConfigPath(config, p.configPath as string);
          const keys = typeof v === "string" ? [v] : Array.isArray(v) ? v.filter((x): x is string => typeof x === "string")
            : v && typeof v === "object" ? Object.keys(v) : fail("EINVALID");
          const u = { id: "u1", name: "Anna", isAdmin: true, ...(opts.user ?? {}) };
          const match = keys.find((k) => k === u.name || k === u.id) ?? null;
          return { match, isAdmin: u.isAdmin } as JSONValue;
        }
        case "calendar": {
          if (perms && !(perms.entities?.sensitiveDomains ?? []).includes("calendar")) fail("EDENIED");
          const list = ids(p.entity_ids, LIMITS.maxHistoryEntities);
          if (list.some((id) => !id.startsWith("calendar."))) fail("EINVALID");
          const [start, end] = windowOf(p, LIMITS.maxCalendarDays);
          const all = list.flatMap((id) => fixture(opts.calendars, id, { start, end, now: store.clock() }) ?? [])
            .filter((ev) => Date.parse(ev.end) > start && Date.parse(ev.start) < end);
          all.sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
          return all.slice(0, LIMITS.maxCalendarEvents) as unknown as JSONValue;
        }
        case "action": {
          const a = p.action as Record<string, JSONValue> | undefined;
          if (!a || typeof a !== "object" || Array.isArray(a) || typeof a.action !== "string") return fail("EINVALID");
          const entity = typeof a.entity === "string" ? a.entity : typeof p.entity_id === "string" ? p.entity_id : undefined;
          const log = () => actions.push({ action: a as ActionConfig, ...(entity ? { entity } : {}) });
          switch (a.action) {
            case "none": return null;
            case "url": return fail("EDENIED");
            case "toggle": {
              if (!entity) fail("EINVALID");
              if (!readable(entity!)) fail("EDENIED");
              const domain = entity!.split(".")[0];
              if (perms && !(perms.services ?? []).some((s) => s === `${domain}.toggle` || s === "homeassistant.toggle")) fail("EDENIED");
              if (opts.serviceError) throw new HomaticError(opts.serviceError);
              calls.push({ domain, service: "toggle", data: {}, target: { entity_id: entity! } });
              log();
              return null;
            }
            case "more-info":
              if (!entity) fail("EINVALID");
              if (!readable(entity!)) fail("EDENIED");
              log();
              return null;
            case "navigate": {
              const path = a.navigation_path;
              if (typeof path !== "string" || !/^[/#]/.test(path) || path.length > 256 || path.includes("://")) fail("EINVALID");
              log();
              return null;
            }
            case "perform-action":
            case "call-service": {
              const name = a.action === "perform-action" ? a.perform_action : (a.service ?? a.perform_action);
              if (typeof name !== "string") fail("EINVALID");
              const data = ((a.data ?? a.service_data ?? {}) as Record<string, JSONValue>);
              const targets = [data.entity_id, (a.target as Record<string, JSONValue> | undefined)?.entity_id].flatMap((v) => v === undefined ? [] : Array.isArray(v) ? v : [v]);
              if (targets.some((t) => !readable(t))) fail("EDENIED");
              service(name as string, data, a.target);
              log();
              return null;
            }
          }
          return fail("EINVALID");
        }
        case "areas": {
          const areas: Area[] = (opts.areas ?? [])
            .map((a) => ({ area_id: a.area_id, name: a.name, floor_id: a.floor_id ?? null, icon: a.icon ?? null, entities: a.entities.filter(readable) }))
            .filter((a) => a.entities.length > 0);
          const floors = (opts.floors ?? []).filter((f) => areas.some((a) => a.floor_id === f.floor_id));
          return { areas, floors } as unknown as JSONValue;
        }
        case "device": {
          if (typeof p.configPath !== "string") fail("EINVALID");
          if (perms && !perms.entities?.devices) fail("EDENIED");
          const id = resolveConfigPath(config, p.configPath as string);
          if (typeof id !== "string" || (perms && !deviceIds.has(id))) fail("EDENIED");
          const d = (opts.devices ?? []).find((x) => x.id === id);
          if (!d) throw new HomaticError("EFAILED");
          const entities = deviceEntities(d)
            .filter((e) => readable(e.entity_id))
            .map((e) => ({ entity_id: e.entity_id, translation_key: e.translation_key ?? null, platform: e.platform ?? "unknown" }))
            .sort((a, b) => a.entity_id < b.entity_id ? -1 : a.entity_id > b.entity_id ? 1 : 0);
          return { id: d.id, name: d.name, manufacturer: d.manufacturer ?? null, model: d.model ?? null, entities } as unknown as JSONValue;
        }
      }
      throw new HomaticError("EINVALID");
    },
    log() {},
  };

  const entities: Record<string, HassEntity> = {};
  // Templates run in HA with the user's access, so they see every fixture entity, readable or not.
  const allEntities: Record<string, HassEntity> = {};
  for (const [id, e] of Object.entries(opts.entities ?? {})) { const x = toEntity(id, e); allEntities[id] = x; if (grantable(x)) entities[id] = x; }
  function emitTemplate(sid: number) {
    const t = templateSubs.get(sid);
    if (!t) return;
    const fx = opts.templates;
    let result = typeof fx === "function" ? fx(t.template, t.variables) : fx?.[t.template];
    if (result === undefined) {
      try { result = renderMockTemplate(t.template, t.variables, allEntities); } catch (e) {
        store.emit(sid, { error: e instanceof Error ? e.message : String(e) });
        return;
      }
    }
    store.emit(sid, { result: result.slice(0, LIMITS.maxTemplateResult) });
  }
  store.apply({ layout: { ...DEFAULT_LAYOUT, ...(opts.layout ?? {}) }, config, entities, theme: opts.theme ?? { colorScheme: "light" }, locale: opts.locale ?? { language: "en", uses24h: true }, epoch: 1 });
  const root = { rootId: 1, bridge, store };
  renderer.render(1, createElement(RootContext.Provider, { value: root }, createElement(Component)));

  async function settle() {
    for (let i = 0; i < 5; i++) { await tick(); renderer.flush(); }
    gesture = false;
    if (errors.length) throw errors[0];
  }
  await settle();

  function walk(n: TreeNode, out: TreeNode[]) { out.push(n); n.children.forEach((c) => walk(c, out)); return out; }
  const all = () => walk(tree.root, []);
  function cb(n: TreeNode, prop: string) {
    const ref = n.props[prop];
    if (!isCallbackRef(ref)) throw new Error(`${n.type} has no ${prop}`);
    gesture = true;
    return ref.$cb;
  }

  const r: Rendered = {
    tree,
    findAll: (type) => all().filter((n) => n.type === type),
    find(type, predicate) {
      const n = all().find((x) => x.type === type && (!predicate || predicate(x)));
      if (!n) throw new Error(`no ${type} in\n${r.toString()}`);
      return n;
    },
    getByText(text) {
      const labelled = all().filter((x) => x.type !== "#text" && x.children.some((c) => c.type === "#text"));
      const n = labelled.find((x) => textOf(x) === text) ?? labelled.find((x) => textOf(x).includes(text));
      if (!n) throw new Error(`no text "${text}" in\n${r.toString()}`);
      return n;
    },
    text: (n) => textOf(n ?? tree.root),
    toString: () => tree.root.children.map((c) => serialize(c)).join("\n"),
    async press(n) { renderer.dispatch(1, cb(n, "onPress"), {}); await settle(); },
    async toggle(n, value) { renderer.dispatch(1, cb(n, "onChange"), { value }); await settle(); },
    async slide(n, value, o = {}) {
      renderer.dispatch(1, cb(n, "onChange"), { value });
      if (o.end !== false && isCallbackRef(n.props.onEnd)) renderer.dispatch(1, cb(n, "onEnd"), { value });
      await settle();
    },
    async pick(n, value) { renderer.dispatch(1, cb(n, "onChange"), { value }); await settle(); },
    async type(n, text, o = {}) {
      if (isCallbackRef(n.props.onChange)) renderer.dispatch(1, cb(n, "onChange"), { value: text });
      if (o.submit) renderer.dispatch(1, cb(n, "onSubmit"), { value: text });
      if (!isCallbackRef(n.props.onChange) && !o.submit) cb(n, "onChange");
      await settle();
    },
    async longPress(n) { renderer.dispatch(1, cb(n, "onLongPress"), {}); await settle(); },
    async doubleTap(n) { renderer.dispatch(1, cb(n, "onDoubleTap"), {}); await settle(); },
    async tapAt(n, x, y) {
      if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) throw new Error(`tapAt: x and y are 0–1, got ${x}, ${y}`);
      renderer.dispatch(1, cb(n, "onTapLocation"), { x, y });
      await settle();
    },
    async pressStart(n) { gesture = true; renderer.dispatch(1, cb(n, "onPressStart"), {}); await settle(); },
    async pressEnd(n) { renderer.dispatch(1, cb(n, "onPressEnd"), {}); await settle(); },
    async drag(n, points) {
      if (!points.length) throw new Error("drag: give at least one point");
      points.forEach(([x, y], i) => renderer.dispatch(1, cb(n, "onDragLocation"), { x, y, phase: i === points.length - 1 ? "ended" : "changed" }));
      await settle();
    },
    async dragAt(n, x, y, phase) { renderer.dispatch(1, cb(n, "onDragLocation"), { x, y, phase }); await settle(); },
    async swipe(n, direction) { renderer.dispatch(1, cb(n, "onSwipe"), { direction }); await settle(); },
    async page(n, index) {
      if (!(Number.isInteger(index) && index >= 0 && index < Math.max(n.children.length, 1))) throw new Error(`page: index is 0–${n.children.length - 1}, got ${index}`);
      renderer.dispatch(1, cb(n, "onIndexChange"), { index });
      await settle();
    },
    async select(n, point) { renderer.dispatch(1, cb(n, "onSelect"), point); await settle(); },
    async dismiss(n) { renderer.dispatch(1, cb(n, "onDismiss"), {}); await settle(); },
    async advance(ms) { now = store.clock() + ms; store.apply({}); renderer.flush(); await settle(); },
    childCard(n) {
      const path = n.props.configPath;
      if (typeof path !== "string") throw new Error(`${n.type} has no configPath`);
      if (n.props.as === "row") {
        const row = childRowConfig(config, path) as string | Record<string, JSONValue> | undefined;
        if (!row) throw new Error(`configPath "${path}" is not an entities row in the config`);
        const base = typeof row === "string" ? { entity: row } : row;
        const { config: card, dropped } = applyChildOverrides(base, n.props.overrides, (id) => readable(id));
        return { path, card, dropped, text: opts.childCards?.[path] ?? `[row ${String(card.type ?? card.entity)}]` };
      }
      const base = childCardConfig(config, path) as Record<string, JSONValue> | undefined;
      if (!base) throw new Error(`configPath "${path}" is not a card in the config`);
      const { config: card, dropped } = applyChildOverrides(base, n.props.overrides, (id) => readable(id));
      if (typeof card.type !== "string") throw new Error(`configPath "${path}" has no card type after overrides`);
      return { path, card, dropped, text: opts.childCards?.[path] ?? `[${String(card.type)}]` };
    },
    async setLayout(l) {
      store.apply({ layout: { ...store.layout, ...l } });
      renderer.flush();
      await settle();
    },
    async setEntity(id, e) {
      const x = toEntity(id, e);
      allEntities[id] = x;
      store.apply({ entities: { [id]: grantable(x) ? x : null } });
      for (const sid of templateSubs.keys()) emitTemplate(sid);
      renderer.flush();
      await settle();
    },
    async emit(profile, eventType, data) {
      for (const [id, s] of subs) if (s.profile === profile && s.eventType === eventType) store.emit(id, data);
      renderer.flush();
      await settle();
    },
    settle,
    unmount() { renderer.unmount(1); },
    calls, actions, requests, storage,
    subscriptions: () => subs.size,
    callbackCount: () => renderer.callbackCount(1),
  };
  return r;
}

/** One named scenario of a card: render options plus an optional `play` that interacts to reach a state. */
export interface Story extends RenderOptions {
  name: string;
  play?(r: Rendered): Promise<void> | void;
}

/** A plugin's `stories.tsx` default export (typing only). */
export function defineStories(stories: Story[]): Story[] { return stories; }

/** Renders a story (with the plugin's manifest unless the story has its own) and runs its `play`. */
export async function renderStory(Component: ComponentType, story: Story, base: RenderOptions = {}): Promise<Rendered> {
  const { name: _name, play, ...opts } = story;
  const r = await render(Component, { ...base, ...opts });
  await play?.(r);
  await r.settle();
  return r;
}
