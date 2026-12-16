import { ROOT_ID, TEXT_TYPE, type Op, type Props } from "@homatic/renderer";

export interface TreeNode {
  id: number;
  type: string;
  props: Props;
  children: TreeNode[];
}

/** Applies op batches like the app does (and throws where the app would reject the batch). */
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
        case "create":
          if (this.nodes.has(o.id) || o.id === ROOT_ID) throw new Error(`duplicate node ${o.id}`);
          this.nodes.set(o.id, { id: o.id, type: o.type, props: { ...o.props }, children: [] });
          break;
        case "append": {
          const p = this.get(o.parent), c = this.get(o.child);
          p.children = p.children.filter((x) => x !== c);
          p.children.push(c);
          break;
        }
        case "insert": {
          const p = this.get(o.parent), c = this.get(o.child), b = this.get(o.before);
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
          n.props = { ...n.props, ...o.props };
          for (const k of o.unset ?? []) delete n.props[k];
          break;
        }
        case "text":
          this.get(o.id).props = { value: o.value };
          break;
      }
    }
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
