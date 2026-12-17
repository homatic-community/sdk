import { createElement, type ComponentType } from "react";
import { createRenderer, isCallbackRef } from "@homatic/renderer";
import type { HassEntity, HostBridge, JSONValue, RequestKind } from "@homatic/sdk";
import { HomaticError, RootContext, RootStore, SharedStorage } from "@homatic/sdk/internal";
import { OpTree, SchemaError, checkProps, serialize, textOf, type TreeNode } from "./tree.ts";

export { OpTree, SchemaError, checkProps, serialize, textOf, type TreeNode };

/** A fake integration behind a profile name (what the app's integration profiles reach in Home Assistant). */
export interface MockIntegration {
  ws?(message: Record<string, JSONValue>): JSONValue | Promise<JSONValue>;
  rest?(method: string, path: string, body: Record<string, JSONValue>): JSONValue | Promise<JSONValue>;
}

export interface RenderOptions {
  config?: Record<string, JSONValue>;
  /** entity_id → state string or a partial entity. */
  entities?: Record<string, string | Partial<HassEntity>>;
  /** The plugin's manifest: `permissions.services`, `storage` and `integrations` are enforced like the app does. */
  manifest?: { permissions?: { services?: string[]; storage?: number; integrations?: string[] } };
  storage?: Record<string, JSONValue>;
  theme?: { colorScheme: "light" | "dark" };
  locale?: { language: string; uses24h: boolean };
  integrations?: Record<string, MockIntegration>;
  /** Make every service call fail with this code. */
  serviceError?: "EFAILED" | "EDENIED";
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
  setEntity(id: string, e: string | Partial<HassEntity>): Promise<void>;
  /** Delivers an event to subscriptions of `profile`/`eventType`. */
  emit(profile: string, eventType: string, data: JSONValue): Promise<void>;
  /** Lets pending promises and effects run. */
  settle(): Promise<void>;
  unmount(): void;
  calls: ServiceCall[];
  requests: { kind: RequestKind; payload: JSONValue }[];
  storage: SharedStorage;
  subscriptions(): number;
  callbackCount(): number;
}

function toEntity(id: string, e: string | Partial<HassEntity>): HassEntity {
  const base: HassEntity = { entity_id: id, state: "unknown", attributes: {}, last_changed: "", last_updated: "" };
  return typeof e === "string" ? { ...base, state: e } : { ...base, ...e, entity_id: id };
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
      try { tree.apply(ops); opts.onCommit?.(tree); } catch (e) { errors.push(e); opts.onCommit?.(tree, e); }
    },
    onError(_r, e) { errors.push(e); opts.onCommit?.(tree, e); },
  });
  const storage = new SharedStorage({ ...(opts.storage ?? {}) });
  const store = new RootStore(storage);
  const calls: ServiceCall[] = [];
  const requests: { kind: RequestKind; payload: JSONValue }[] = [];
  const subs = new Map<number, { profile: string; eventType: string }>();
  let nextSub = 1;
  const perms = opts.manifest?.permissions;

  const bridge: HostBridge = {
    async request(_rootId, kind, payload) {
      requests.push({ kind, payload });
      const p = payload as Record<string, JSONValue>;
      const profileAllowed = (name: JSONValue) => !perms || (perms.integrations ?? []).includes(String(name));
      switch (kind) {
        case "service": {
          const name = `${p.domain}.${p.service}`;
          if (perms && !(perms.services ?? []).includes(name)) throw new HomaticError("EDENIED");
          if (opts.serviceError) throw new HomaticError(opts.serviceError);
          calls.push({ domain: String(p.domain), service: String(p.service), data: (p.data ?? {}) as Record<string, JSONValue>, target: p.target });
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
          return await i.ws(p.message as Record<string, JSONValue>);
        }
        case "rest": {
          const i = opts.integrations?.[String(p.profile)];
          if (!i?.rest || !profileAllowed(p.profile)) throw new HomaticError("EDENIED");
          return await i.rest(String(p.method), String(p.path), p.body as Record<string, JSONValue>);
        }
        case "subscribe": {
          if (!opts.integrations?.[String(p.profile)] || !profileAllowed(p.profile)) throw new HomaticError("EDENIED");
          const id = nextSub++;
          subs.set(id, { profile: String(p.profile), eventType: String(p.eventType) });
          return { subscription: id };
        }
        case "unsubscribe":
          subs.delete(Number(p.subscription));
          return null;
      }
      throw new HomaticError("EINVALID");
    },
    log() {},
  };

  const entities: Record<string, HassEntity> = {};
  for (const [id, e] of Object.entries(opts.entities ?? {})) entities[id] = toEntity(id, e);
  store.apply({ config: opts.config ?? {}, entities, theme: opts.theme ?? { colorScheme: "light" }, locale: opts.locale ?? { language: "en", uses24h: true }, epoch: 1 });
  const root = { rootId: 1, bridge, store };
  renderer.render(1, createElement(RootContext.Provider, { value: root }, createElement(Component)));

  async function settle() {
    for (let i = 0; i < 5; i++) { await tick(); renderer.flush(); }
    if (errors.length) throw errors[0];
  }
  await settle();

  function walk(n: TreeNode, out: TreeNode[]) { out.push(n); n.children.forEach((c) => walk(c, out)); return out; }
  const all = () => walk(tree.root, []);
  function cb(n: TreeNode, prop: string) {
    const ref = n.props[prop];
    if (!isCallbackRef(ref)) throw new Error(`${n.type} has no ${prop}`);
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
    async setEntity(id, e) { store.apply({ entities: { [id]: toEntity(id, e) } }); renderer.flush(); await settle(); },
    async emit(profile, eventType, data) {
      for (const [id, s] of subs) if (s.profile === profile && s.eventType === eventType) store.emit(id, data);
      renderer.flush();
      await settle();
    },
    settle,
    unmount() { renderer.unmount(1); },
    calls, requests, storage,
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
