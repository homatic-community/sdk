import type { JSONValue } from "./bridge.ts";

/** An entity as Home Assistant's frontend sees it. */
export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, JSONValue>;
  last_changed: string;
  last_updated: string;
}

export interface Theme {
  colorScheme: "light" | "dark";
}

/** The user's language and clock format in the app. */
export interface Locale {
  /** BCP 47 language code, e.g. `"en"`, `"hu"`. */
  language: string;
  /** Whether times are shown as 13:00 (true) or 1:00 PM (false). */
  uses24h: boolean;
}

/** Sizes in points: the card's own width, and the app window (the phone's screen, or the iPad window). */
export interface Layout {
  width: number;
  viewportWidth: number;
  viewportHeight: number;
}

/** What the host pushes into a root: a full snapshot on mount, then patches. */
export interface StatePatch {
  config?: Record<string, JSONValue>;
  /** entity_id → new state, or `null` when the entity is gone or no longer allowed. */
  entities?: Record<string, HassEntity | null>;
  theme?: Theme;
  locale?: Locale;
  /** The card's width and the window size (SDK 0.2.1); the host resends it when either changes. */
  layout?: Layout;
  /** Bumped by the host on every reconnect; `useRequest` refetches. */
  epoch?: number;
}

type Listener = () => void;

/** Plugin-wide key/value data; every root of the plugin shares it. */
export class SharedStorage {
  data: Record<string, JSONValue>;
  private listeners = new Set<Listener>();
  constructor(data: Record<string, JSONValue> = {}) { this.data = data; }
  set(key: string, value: JSONValue) {
    const next = { ...this.data };
    if (value === null) delete next[key]; else next[key] = value;
    this.data = next;
    this.listeners.forEach((l) => l());
  }
  subscribe = (l: Listener) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };
}

/** One card's state. Hooks read it through `useSyncExternalStore`. */
export class RootStore {
  config: Record<string, JSONValue> = {};
  entities: Record<string, HassEntity> = {};
  theme: Theme = { colorScheme: "light" };
  locale: Locale = { language: "en", uses24h: true };
  /** Hosts older than 0.2.1 send none: an iPhone-sized default. */
  layout: Layout = { width: 358, viewportWidth: 390, viewportHeight: 844 };
  epoch = 0;
  /** Wall clock in epoch ms (`useNow`); `@homatic/testing` pins it. */
  clock: () => number = () => Date.now();
  private listeners = new Set<Listener>();
  private events = new Map<number, (data: JSONValue) => void>();

  constructor(readonly storage: SharedStorage) {}

  apply(p: StatePatch) {
    if (p.config) this.config = p.config;
    if (p.theme) this.theme = p.theme;
    if (p.locale) this.locale = p.locale;
    if (p.layout) this.layout = p.layout;
    if (p.epoch !== undefined) this.epoch = p.epoch;
    if (p.entities) {
      const next = { ...this.entities };
      for (const [id, e] of Object.entries(p.entities)) {
        if (e) next[id] = e; else delete next[id];
      }
      this.entities = next;
    }
    this.listeners.forEach((l) => l());
  }

  subscribe = (l: Listener) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };

  onEvent(sub: number, handler: (data: JSONValue) => void) { this.events.set(sub, handler); }
  offEvent(sub: number) { this.events.delete(sub); }
  /** Delivers a subscription event (called by the runtime). */
  emit(sub: number, data: JSONValue) { this.events.get(sub)?.(data); }
}
