import { ROOT_ID, TEXT_TYPE, isCallbackRef, type Op, type Props, type PropValue } from "@homatic/renderer";
import { PRIMITIVES, type PrimitiveSpec } from "@homatic/sdk/internal";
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

/** Why `props` don't fit primitive `type` (as the app's PrimitiveSchema.check), or undefined. */
export function checkProps(type: string, props: Props): string | undefined {
  const spec = specs[type];
  if (!spec) return `unknown primitive ${type}`;
  for (const [k, v] of Object.entries(props)) {
    const p = spec.props[k];
    if (!p) return `${type}: unknown prop ${k}`;
    const bad = checkValue(p, v);
    if (bad) return `${type}.${k}: ${bad}`;
  }
  return undefined;
}

function checkValue(p: PrimitiveSpec["props"][string], v: PropValue): string | undefined {
  switch (p.kind) {
    case "number":
      if (typeof v !== "number") return "wrong type";
      return Number.isFinite(v) && v >= p.min && v <= p.max ? undefined : `${v} out of range`;
    case "string":
      if (typeof v !== "string") return "wrong type";
      return v.length > p.maxLength ? `longer than ${p.maxLength}` : undefined;
    case "enum":
      if (typeof v !== "string") return "wrong type";
      return p.values.includes(v) ? undefined : `${v} not allowed`;
    case "boolean":
      return typeof v === "boolean" ? undefined : "wrong type";
    case "callback":
      return isCallbackRef(v) ? undefined : "bad callback";
  }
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

  /** Text only inside `Text`/`Button`, nodes only inside stacks and the root, nothing in leaf primitives. */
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
