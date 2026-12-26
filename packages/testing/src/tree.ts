import { ROOT_ID, TEXT_TYPE, isCallbackRef, type Op, type Props, type PropValue } from "@homatic/renderer";
import { COLOR_TOKENS, CONFIG_PATH_PATTERN, HEX_COLOR_PATTERN, PRIMITIVES, type DataShape, type PrimitiveSpec } from "@homatic/sdk/internal";
import { LIMITS } from "@homatic/sdk";

export interface TreeNode {
  id: number;
  type: string;
  props: Props;
  children: TreeNode[];
}

/** A batch the app would reject: the card shows its error state instead. */
export class SchemaError extends Error {
  constructor(reason: string) {
    super(`schema: ${reason}`);
    this.name = "SchemaError";
  }
}

const specs = PRIMITIVES as Record<string, PrimitiveSpec>;

/*
 * Validation rules (the app's PrimitiveSchema.check / PluginTree.checkSize must do exactly the same):
 * - unknown primitive / unknown prop → reject.
 * - number: finite, min ≤ v ≤ max. string: length (UTF-16 units) ≤ maxLength and, if `pattern`, the whole string
 *   matches it. enum: one of `values`. boolean. callback: `{"$cb": n}`.
 * - color: a string that is a COLOR_TOKENS entry, one of the prop's `extra` values, or matches
 *   HEX_COLOR_PATTERN (`#rrggbb` / `#rrggbbaa`, case-insensitive).
 * - data: first its JSON (UTF-8, as JSON.stringify writes it) is ≤ `maxBytes`; then the value is walked against
 *   `shape`: number (finite, min/max if set; `null` only when `nullable`), string (maxLength, pattern), boolean,
 *   color (as above), enum, array (≤ maxItems, every item), object (plain object, no keys outside `properties`,
 *   every `required` key present); then, if `total`, the summed length of every array found under key
 *   `total.key` (at any depth) is ≤ `total.max`. Errors name the path, e.g. `Chart.series[1].y[3]: wrong type`.
 * - size: the JSON bytes of all props EXCEPT data-kind props are ≤ LIMITS.maxPropBytes.
 */
/** Why `props` don't fit primitive `type` (as the app's PrimitiveSchema.check), or undefined. */
export function checkProps(type: string, props: Props): string | undefined {
  const spec = specs[type];
  if (!spec) return `unknown primitive ${type}`;
  const sized: Props = {};
  for (const [k, v] of Object.entries(props)) {
    const p = spec.props[k];
    if (!p) return `${type}: unknown prop ${k}`;
    const bad = checkValue(p, v, `${type}.${k}`);
    if (bad) return bad;
    if (p.kind !== "data") sized[k] = v;
  }
  if (jsonBytes(sized) > LIMITS.maxPropBytes) return `${type}: props over ${LIMITS.maxPropBytes} bytes`;
  return undefined;
}

const HEX = new RegExp(HEX_COLOR_PATTERN);
const regexes = new Map<string, RegExp>();
const matches = (pattern: string, s: string) => {
  let r = regexes.get(pattern);
  if (!r) regexes.set(pattern, (r = new RegExp(pattern)));
  return r.test(s);
};
const encoder = new TextEncoder();
const jsonBytes = (v: unknown) => encoder.encode(JSON.stringify(v)).length;

/** Whether `v` is a valid colour value (token, `extra`, or hex). */
export function isColor(v: unknown, extra: readonly string[] = []): boolean {
  return typeof v === "string" && ((COLOR_TOKENS as readonly string[]).includes(v) || extra.includes(v) || HEX.test(v));
}

function checkValue(p: PrimitiveSpec["props"][string], v: PropValue, at: string): string | undefined {
  const bad = (why: string) => `${at}: ${why}`;
  switch (p.kind) {
    case "number":
      if (typeof v !== "number") return bad("wrong type");
      return Number.isFinite(v) && v >= p.min && v <= p.max ? undefined : bad(`${v} out of range`);
    case "string":
      if (typeof v !== "string") return bad("wrong type");
      if (v.length > p.maxLength) return bad(`longer than ${p.maxLength}`);
      return p.pattern && !matches(p.pattern, v) ? bad("doesn't match the pattern") : undefined;
    case "enum":
      if (typeof v !== "string") return bad("wrong type");
      return p.values.includes(v) ? undefined : bad(`${v} not allowed`);
    case "boolean":
      return typeof v === "boolean" ? undefined : bad("wrong type");
    case "callback":
      return isCallbackRef(v) ? undefined : bad("bad callback");
    case "color":
      if (typeof v !== "string") return bad("wrong type");
      return isColor(v, p.extra) ? undefined : bad(`${v} is not a colour`);
    case "data": {
      const bytes = jsonBytes(v);
      if (bytes > p.maxBytes) return bad(`${bytes} bytes, over ${p.maxBytes}`);
      const why = checkShape(p.shape, v, at);
      if (why) return why;
      if (p.total) {
        const n = countUnder(v, p.total.key);
        if (n > p.total.max) return bad(`${n} ${p.total.key} values in total, over ${p.total.max}`);
      }
      return undefined;
    }
  }
}

function checkShape(s: DataShape, v: PropValue, at: string): string | undefined {
  const bad = (why: string) => `${at}: ${why}`;
  switch (s.type) {
    case "number":
      if (v === null && s.nullable) return undefined;
      if (typeof v !== "number" || !Number.isFinite(v)) return bad("wrong type");
      return (s.min !== undefined && v < s.min) || (s.max !== undefined && v > s.max) ? bad(`${v} out of range`) : undefined;
    case "string":
      if (typeof v !== "string") return bad("wrong type");
      if (v.length > s.maxLength) return bad(`longer than ${s.maxLength}`);
      return s.pattern && !matches(s.pattern, v) ? bad("doesn't match the pattern") : undefined;
    case "boolean":
      return typeof v === "boolean" ? undefined : bad("wrong type");
    case "color":
      return isColor(v) ? undefined : bad(`${typeof v === "string" ? v : "value"} is not a colour`);
    case "enum":
      return typeof v === "string" && s.values.includes(v) ? undefined : bad(`${String(v)} not allowed`);
    case "array": {
      if (!Array.isArray(v)) return bad("wrong type");
      if (v.length > s.maxItems) return bad(`more than ${s.maxItems} items`);
      for (let i = 0; i < v.length; i++) {
        const why = checkShape(s.items, v[i], `${at}[${i}]`);
        if (why) return why;
      }
      return undefined;
    }
    case "object": {
      if (typeof v !== "object" || v === null || Array.isArray(v)) return bad("wrong type");
      for (const [k, x] of Object.entries(v)) {
        const ps = s.properties[k];
        if (!ps) return bad(`unknown key ${k}`);
        const why = checkShape(ps, x, `${at}.${k}`);
        if (why) return why;
      }
      for (const k of s.required ?? []) if (!(k in v)) return bad(`missing ${k}`);
      return undefined;
    }
  }
}

function countUnder(v: PropValue, key: string): number {
  if (Array.isArray(v)) return v.reduce<number>((n, x) => n + countUnder(x, key), 0);
  if (typeof v !== "object" || v === null) return 0;
  let n = 0;
  for (const [k, x] of Object.entries(v)) n += k === key && Array.isArray(x) ? x.length : countUnder(x, key);
  return n;
}

const FORBIDDEN_KEYS = ["__proto__", "constructor", "prototype"];

/**
 * The subtree of `config` at a ChildCard `configPath` (`cards[2]`, `card`, `sections[0].cards[1]`), or undefined
 * when the path is malformed or leads nowhere. The host renders only a card object (one with a string `type`)
 * found this way: a plugin can pick from its own config but never build a card.
 */
export function resolveConfigPath(config: unknown, path: string): unknown {
  if (!matches(CONFIG_PATH_PATTERN, path)) return undefined;
  let cur: unknown = config;
  for (const m of path.matchAll(/\["([^"\\]+)"\]|([A-Za-z_][A-Za-z0-9_]*)|\[([0-9]+)\]/g)) {
    const key = m[1] ?? m[2];
    if (key !== undefined) {
      if (FORBIDDEN_KEYS.includes(key) || typeof cur !== "object" || cur === null || Array.isArray(cur) || !Object.hasOwn(cur, key)) return undefined;
      cur = (cur as Record<string, unknown>)[key];
    } else {
      if (!Array.isArray(cur)) return undefined;
      cur = cur[Number(m[3])];
    }
  }
  return cur;
}

/** The card config a ChildCard shows, or undefined (not an object with a string `type`). */
export function childCardConfig(config: unknown, path: string): Record<string, unknown> | undefined {
  const c = resolveConfigPath(config, path);
  return typeof c === "object" && c !== null && !Array.isArray(c) && typeof (c as { type?: unknown }).type === "string"
    ? (c as Record<string, unknown>)
    : undefined;
}

/** The entities-card row a `ChildCard as="row"` shows: an entity id string, or an object with `entity` or `type`. */
export function childRowConfig(config: unknown, path: string): string | Record<string, unknown> | undefined {
  const c = resolveConfigPath(config, path);
  if (typeof c === "string") return /^[a-z_][a-z0-9_]*\.[a-z0-9_]+$/.test(c) ? c : undefined;
  if (typeof c !== "object" || c === null || Array.isArray(c)) return undefined;
  const o = c as Record<string, unknown>;
  return typeof o.entity === "string" || typeof o.type === "string" ? o : undefined;
}

/** Keys a `ChildCard.overrides` value may not pass through or hold: actions stay as the user wrote them. */
export const OVERRIDE_ACTION_KEYS = /(^|_)action$|^actions$|^perform_action$|^service(_data)?$|^data$|^target$|^confirmation$|^navigation_path$|^url(_path)?$/;
const ENTITY_ID = /^[a-z_][a-z0-9_]*\.[a-z0-9_]+$/;

function overrideValueOk(v: unknown, readable: (id: string) => boolean, depth = 0): boolean {
  if (depth > 12) return false;
  if (typeof v === "string") return !ENTITY_ID.test(v) || readable(v);
  if (Array.isArray(v)) return v.every((x) => overrideValueOk(x, readable, depth + 1));
  if (v && typeof v === "object") {
    return Object.entries(v).every(([k, x]) => !FORBIDDEN_KEYS.includes(k) && !OVERRIDE_ACTION_KEYS.test(k) && overrideValueOk(x, readable, depth + 1));
  }
  return true;
}

/**
 * A ChildCard subtree with its `overrides` applied the way the app applies them (SDK 0.2.3): each `path` (relative
 * to the subtree) must lead to a string containing `${` and stay out of action keys; the value (`json`) may not
 * hold action keys or name an entity the card can't read. Overrides breaking a rule are dropped; the rest apply.
 * Returns the new subtree and the paths that were dropped.
 */
export function applyChildOverrides<T>(sub: T, overrides: unknown, readable: (id: string) => boolean): { config: T; dropped: string[] } {
  if (!Array.isArray(overrides) || overrides.length === 0) return { config: sub, dropped: [] };
  const out = structuredClone(sub) as unknown;
  const dropped: string[] = [];
  for (const o of overrides as { path?: unknown; json?: unknown }[]) {
    const path = typeof o?.path === "string" ? o.path : "";
    const steps = matches(CONFIG_PATH_PATTERN, path) ? [...path.matchAll(/\["([^"\\]+)"\]|([A-Za-z_][A-Za-z0-9_]*)|\[([0-9]+)\]/g)] : [];
    let value: unknown;
    try { value = JSON.parse(String(o?.json)); } catch { dropped.push(path); continue; }
    let parent: unknown = out, last: string | number | undefined, ok = steps.length > 0;
    for (let i = 0; i < steps.length && ok; i++) {
      const m = steps[i]!;
      const key = m[1] ?? m[2];
      if (last !== undefined) parent = (parent as Record<string | number, unknown>)[last];
      if (key !== undefined) {
        ok = !FORBIDDEN_KEYS.includes(key) && !OVERRIDE_ACTION_KEYS.test(key) && typeof parent === "object" && parent !== null && !Array.isArray(parent) && Object.hasOwn(parent, key);
        last = key;
      } else {
        ok = Array.isArray(parent) && Number(m[3]) < parent.length;
        last = Number(m[3]);
      }
    }
    const current = ok ? (parent as Record<string | number, unknown>)[last!] : undefined;
    if (!ok || typeof current !== "string" || !current.includes("${") || !overrideValueOk(value, readable)) { dropped.push(path); continue; }
    (parent as Record<string | number, unknown>)[last!] = value;
  }
  return { config: out as T, dropped };
}

/** Applies op batches like the app does (and throws a `SchemaError` where the app would reject the batch). */
export class OpTree {
  nodes = new Map<number, TreeNode>();
  root: TreeNode = { id: ROOT_ID, type: "#root", props: {}, children: [] };
  batches: Op[][] = [];

  apply(ops: Op[]) {
    this.batches.push(ops);
    for (const o of ops) {
      switch (o.op) {
        case "root":
          this.nodes.clear();
          this.root.children = [];
          break;
        case "create": {
          if (this.nodes.has(o.id) || o.id === ROOT_ID) throw new Error(`duplicate node ${o.id}`);
          if (o.type === TEXT_TYPE) {
            if (Object.keys(o.props).length !== 1 || typeof o.props.value !== "string") throw new SchemaError("bad text node");
          } else {
            const bad = checkProps(o.type, o.props);
            if (bad) throw new SchemaError(bad);
          }
          if (this.nodes.size >= LIMITS.maxNodes) throw new SchemaError(`more than ${LIMITS.maxNodes} nodes`);
          this.nodes.set(o.id, { id: o.id, type: o.type, props: { ...o.props }, children: [] });
          break;
        }
        case "append": {
          const p = this.get(o.parent), c = this.get(o.child);
          this.checkChild(p, c);
          p.children = p.children.filter((x) => x !== c);
          p.children.push(c);
          break;
        }
        case "insert": {
          const p = this.get(o.parent), c = this.get(o.child), b = this.get(o.before);
          this.checkChild(p, c);
          p.children = p.children.filter((x) => x !== c);
          const i = p.children.indexOf(b);
          if (i < 0) throw new Error(`insert before non-child ${o.before}`);
          p.children.splice(i, 0, c);
          break;
        }
        case "remove": {
          const p = this.get(o.parent), c = this.get(o.child);
          p.children = p.children.filter((x) => x !== c);
          this.drop(c);
          break;
        }
        case "update": {
          const n = this.get(o.id);
          if (n.type === TEXT_TYPE) throw new SchemaError(`update of text node ${o.id}`);
          const props = { ...n.props, ...o.props };
          for (const k of o.unset ?? []) delete props[k];
          const bad = checkProps(n.type, props);
          if (bad) throw new SchemaError(bad);
          n.props = props;
          break;
        }
        case "text":
          this.get(o.id).props = { value: o.value };
          break;
      }
    }
  }

  /** Text only inside `Text`/`Button`, nodes only inside containers and the root, nothing in leaf primitives. */
  private checkChild(p: TreeNode, c: TreeNode) {
    const isText = c.type === TEXT_TYPE;
    if (p.id === ROOT_ID) { if (isText) throw new SchemaError("text at the root"); return; }
    const kind = specs[p.type]?.children ?? "none";
    if (kind === "none") throw new SchemaError(`${p.type} takes no children`);
    if (kind === "text" && !isText) throw new SchemaError(`${p.type} takes only text`);
    if (kind === "nodes" && isText) throw new SchemaError("text outside Text/Button");
  }

  private get(id: number): TreeNode {
    if (id === ROOT_ID) return this.root;
    const n = this.nodes.get(id);
    if (!n) throw new Error(`unknown node ${id}`);
    return n;
  }

  private drop(n: TreeNode) {
    this.nodes.delete(n.id);
    n.children.forEach((c) => this.drop(c));
  }
}

/** The concatenated text of a node (`Text`/`Button` children). */
export function textOf(n: TreeNode): string {
  if (n.type === TEXT_TYPE) return String(n.props.value ?? "");
  return n.children.map(textOf).join("");
}

/** Compact readable form for snapshots: `<HStack spacing=8><Icon name="mdi:x"/></HStack>`. */
export function serialize(n: TreeNode, indent = ""): string {
  if (n.type === TEXT_TYPE) return `${indent}${JSON.stringify(n.props.value)}`;
  const props = Object.entries(n.props).map(([k, v]) => ` ${k}=${JSON.stringify(v)}`).join("");
  if (!n.children.length) return `${indent}<${n.type}${props}/>`;
  return `${indent}<${n.type}${props}>\n${n.children.map((c) => serialize(c, indent + "  ")).join("\n")}\n${indent}</${n.type}>`;
}
