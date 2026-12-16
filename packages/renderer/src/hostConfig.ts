import Reconciler from "react-reconciler";
import { DefaultEventPriority, DiscreteEventPriority, ConcurrentRoot } from "react-reconciler/constants.js";
import { createContext, type ReactNode } from "react";
import { ROOT_ID, TEXT_TYPE, type Op, type Props, type PropValue } from "./protocol.ts";

/** One rendered node; the host mirrors it by `id`. */
interface Instance {
  id: number;
  type: string;
  /** prop name → callback id, stable for the node's lifetime. */
  callbacks: Map<string, number>;
  /** The serialized props last sent, for diffing. */
  sent: Props;
  children: Instance[];
}

interface Container {
  rootId: number;
  nextId: number;
  nextCb: number;
  ops: Op[];
  /** callback id → current function. */
  callbacks: Map<number, (...args: unknown[]) => unknown>;
  cleared: boolean;
}

export interface RendererOptions {
  /** Receives one batch per commit. */
  commit(rootId: number, ops: Op[]): void;
  /** Reports an exception thrown inside a callback or a render (also used for uncaught errors). */
  onError?(rootId: number, error: unknown): void;
}

export interface Renderer {
  /** Renders `element` into root `rootId` (creating the root on first call). Synchronous: the commit is sent before it returns. */
  render(rootId: number, element: ReactNode): void;
  unmount(rootId: number): void;
  /** Calls callback `cbId` of `rootId` with `payload` at discrete-event priority. */
  dispatch(rootId: number, cbId: number, payload: unknown): void;
  /** Runs pending synchronous work (state pushed from outside React). */
  flush(): void;
  /** Live callback count for a root (tests: callbacks are released on unmount). */
  callbackCount(rootId: number): number;
  roots(): number[];
}

// Same as LIMITS.maxTextLength in @homatic/sdk (the app cuts longer text anyway).
const MAX_TEXT = 1000;

function isEvent(name: string) { return /^on[A-Z]/.test(name); }

export function createRenderer(opts: RendererOptions): Renderer {
  let updatePriority = DefaultEventPriority;

  /** Serializes props for the wire: drops children/key/ref, functions → callback refs. */
  function serialize(c: Container, inst: Instance, props: Record<string, unknown>): Props {
    const out: Props = {};
    for (const [k, v] of Object.entries(props)) {
      if (k === "children" || k === "key" || k === "ref" || v === undefined) continue;
      if (typeof v === "function") {
        let cb = inst.callbacks.get(k);
        if (cb === undefined) { cb = c.nextCb++; inst.callbacks.set(k, cb); }
        c.callbacks.set(cb, v as (...a: unknown[]) => unknown);
        out[k] = { $cb: cb };
      } else {
        out[k] = v as PropValue;
      }
    }
    // A function prop that went away releases its callback.
    for (const [k, cb] of inst.callbacks) {
      if (typeof props[k] !== "function") { inst.callbacks.delete(k); c.callbacks.delete(cb); }
    }
    return out;
  }

  function release(c: Container, inst: Instance) {
    for (const cb of inst.callbacks.values()) c.callbacks.delete(cb);
    inst.callbacks.clear();
    for (const ch of inst.children) release(c, ch);
  }

  function same(a: PropValue, b: PropValue) { return a === b || JSON.stringify(a) === JSON.stringify(b); }

  const host = {
    supportsMutation: true,
    supportsPersistence: false,
    supportsHydration: false,
    supportsMicrotasks: true,
    scheduleMicrotask: (fn: () => void) => queueMicrotask(fn),
    isPrimaryRenderer: true,
    noTimeout: -1,
    scheduleTimeout: (fn: () => void, ms?: number) => setTimeout(fn, ms),
    cancelTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
    warnsIfNotActing: false,

    createInstance(type: string, props: Record<string, unknown>, c: Container): Instance {
      const inst: Instance = { id: c.nextId++, type, callbacks: new Map(), sent: {}, children: [] };
      inst.sent = serialize(c, inst, props);
      c.ops.push({ op: "create", id: inst.id, type, props: inst.sent });
      return inst;
    },
    createTextInstance(text: string, c: Container): Instance {
      const inst: Instance = { id: c.nextId++, type: TEXT_TYPE, callbacks: new Map(), sent: {}, children: [] };
      c.ops.push({ op: "create", id: inst.id, type: TEXT_TYPE, props: { value: text.slice(0, MAX_TEXT) } });
      return inst;
    },
    appendInitialChild(parent: Instance, child: Instance) {
      parent.children.push(child);
      containerOf(parent).ops.push({ op: "append", parent: parent.id, child: child.id });
    },
    finalizeInitialChildren() { return false; },
    shouldSetTextContent() { return false; },
    getRootHostContext() { return null; },
    getChildHostContext(parentCtx: null) { return parentCtx; },
    getPublicInstance(inst: Instance) { return inst; },
    prepareForCommit() { return null; },
    resetAfterCommit(c: Container) {
      const ops = c.ops;
      c.ops = [];
      if (ops.length) opts.commit(c.rootId, ops);
    },
    preparePortalMount() {},
    appendChild(parent: Instance, child: Instance) {
      move(parent.children, child);
      parent.children.push(child);
      containerOf(parent).ops.push({ op: "append", parent: parent.id, child: child.id });
    },
    appendChildToContainer(c: Container, child: Instance) {
      c.ops.push({ op: "append", parent: ROOT_ID, child: child.id });
    },
    insertBefore(parent: Instance, child: Instance, before: Instance) {
      move(parent.children, child);
      parent.children.splice(parent.children.indexOf(before), 0, child);
      containerOf(parent).ops.push({ op: "insert", parent: parent.id, child: child.id, before: before.id });
    },
    insertInContainerBefore(c: Container, child: Instance, before: Instance) {
      c.ops.push({ op: "insert", parent: ROOT_ID, child: child.id, before: before.id });
    },
    removeChild(parent: Instance, child: Instance) {
      move(parent.children, child);
      const c = containerOf(parent);
      release(c, child);
      c.ops.push({ op: "remove", parent: parent.id, child: child.id });
    },
    removeChildFromContainer(c: Container, child: Instance) {
      release(c, child);
      c.ops.push({ op: "remove", parent: ROOT_ID, child: child.id });
    },
    commitTextUpdate(inst: Instance, _old: string, text: string) {
      containerOf(inst).ops.push({ op: "text", id: inst.id, value: text.slice(0, MAX_TEXT) });
    },
    commitUpdate(inst: Instance, _type: string, _old: Record<string, unknown>, next: Record<string, unknown>) {
      const c = containerOf(inst);
      const props = serialize(c, inst, next);
      const set: Props = {};
      const unset: string[] = [];
      for (const [k, v] of Object.entries(props)) if (!(k in inst.sent) || !same(inst.sent[k]!, v)) set[k] = v;
      for (const k of Object.keys(inst.sent)) if (!(k in props)) unset.push(k);
      inst.sent = props;
      if (Object.keys(set).length || unset.length) {
        c.ops.push(unset.length ? { op: "update", id: inst.id, props: set, unset } : { op: "update", id: inst.id, props: set });
      }
    },
    commitMount() {},
    hideInstance() {}, unhideInstance() {}, hideTextInstance() {}, unhideTextInstance() {},
    clearContainer(c: Container) {
      if (!c.cleared) { c.cleared = true; c.ops.push({ op: "root" }); }
    },
    detachDeletedInstance() {},
    beforeActiveInstanceBlur() {}, afterActiveInstanceBlur() {},
    getInstanceFromNode() { return null; },
    getInstanceFromScope() { return null; },
    prepareScopeUpdate() {},
    setCurrentUpdatePriority(p: number) { updatePriority = p; },
    getCurrentUpdatePriority() { return updatePriority; },
    resolveUpdatePriority() { return updatePriority || DefaultEventPriority; },
    trackSchedulerEvent() {},
    resolveEventType() { return null; },
    resolveEventTimeStamp() { return -1.1; },
    shouldAttemptEagerTransition() { return false; },
    maySuspendCommit() { return false; },
    maySuspendCommitOnUpdate() { return false; },
    maySuspendCommitInSyncRender() { return false; },
    preloadInstance() { return true; },
    startSuspendingCommit() {},
    suspendInstance() {},
    waitForCommitToBeReady() { return null; },
    getSuspendedCommitReason() { return null; },
    NotPendingTransition: null,
    HostTransitionContext: createContext(null),
    resetFormInstance() {},
    requestPostPaintCallback() {},
    bindToConsole: undefined,
  };

  // Instances don't know their container; a node created in a commit is owned by the root being committed.
  const owner = new WeakMap<Instance, Container>();
  let current: Container | null = null;
  function containerOf(inst: Instance): Container { return owner.get(inst) ?? current!; }
  function move(list: Instance[], child: Instance) { const i = list.indexOf(child); if (i >= 0) list.splice(i, 1); }

  const wrapped = {
    ...host,
    createInstance(type: string, props: Record<string, unknown>, c: Container) {
      current = c;
      const inst = host.createInstance(type, props, c);
      owner.set(inst, c);
      return inst;
    },
    createTextInstance(text: string, c: Container) {
      current = c;
      const inst = host.createTextInstance(text, c);
      owner.set(inst, c);
      return inst;
    },
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const reconciler = Reconciler(wrapped as any);
  const roots = new Map<number, { container: Container; fiber: unknown }>();

  function report(rootId: number) {
    return (error: unknown) => opts.onError?.(rootId, error);
  }

  return {
    render(rootId, element) {
      let r = roots.get(rootId);
      if (!r) {
        const container: Container = { rootId, nextId: 1, nextCb: 1, ops: [], callbacks: new Map(), cleared: false };
        container.ops.push({ op: "root" });
        container.cleared = true;
        const fiber = reconciler.createContainer(container, ConcurrentRoot, null, false, null, `r${rootId}`,
          report(rootId), report(rootId), report(rootId), () => {}, null);
        r = { container, fiber };
        roots.set(rootId, r);
      }
      current = r.container;
      reconciler.updateContainerSync(element, r.fiber as never, null, null);
      reconciler.flushSyncWork();
    },
    unmount(rootId) {
      const r = roots.get(rootId);
      if (!r) return;
      current = r.container;
      reconciler.updateContainerSync(null, r.fiber as never, null, null);
      reconciler.flushSyncWork();
      r.container.callbacks.clear();
      roots.delete(rootId);
    },
    dispatch(rootId, cbId, payload) {
      const r = roots.get(rootId);
      const fn = r?.container.callbacks.get(cbId);
      if (!r || !fn) return;
      const prev = updatePriority;
      updatePriority = DiscreteEventPriority;
      try {
        current = r.container;
        fn(payload);
      } catch (e) {
        opts.onError?.(rootId, e);
      } finally {
        updatePriority = prev;
      }
      reconciler.flushSyncWork();
    },
    flush() { reconciler.flushSyncWork(); },
    callbackCount(rootId) { return roots.get(rootId)?.container.callbacks.size ?? 0; },
    roots() { return [...roots.keys()]; },
  };
}

export type { Instance, Container };
