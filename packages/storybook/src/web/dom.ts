/// <reference lib="dom" />
// The node tree → DOM, drawn like the app's PluginNodeView: same layout defaults, type styles and colour tokens.
// Built with createElement/textContent and CSSOM only (no innerHTML, no style attributes), so it runs under the
// catalog's CSP with Trusted Types.
import type { Rendered, TreeNode } from "@homatic/testing";

export interface Interact {
  press(n: TreeNode): void;
  toggle(n: TreeNode, value: boolean): void;
}

const SVG = "http://www.w3.org/2000/svg";

/** `mdi:name` → SVG path data (only the icons the plugins use are bundled). */
export type IconPaths = Record<string, string>;

/** iOS default spacing between stack children when `spacing` isn't set. */
const DEFAULT_SPACING = 8;

export function renderTree(r: Rendered, icons: IconPaths, interact: Interact | undefined): HTMLElement {
  const root = el("div", "hm-root");
  for (const c of r.tree.root.children) root.append(node(c, "VStack", icons, interact));
  return root;
}

function el(tag: string, cls: string): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  return e;
}

const num = (n: TreeNode, k: string) => (typeof n.props[k] === "number" ? (n.props[k] as number) : undefined);
const str = (n: TreeNode, k: string) => (typeof n.props[k] === "string" ? (n.props[k] as string) : undefined);
const label = (n: TreeNode) => n.children.map((c) => String(c.props.value ?? "")).join("");

/**
 * Whether a node takes all the space offered along an axis, like SwiftUI: a stack with a Spacer along its own axis
 * does, and so does any stack holding such a child (an HStack with a Spacer widens every VStack around it).
 */
function greedy(n: TreeNode, axis: "HStack" | "VStack"): boolean {
  if (n.type !== "HStack" && n.type !== "VStack") return false;
  return n.children.some((c) => (c.type === "Spacer" && n.type === axis) || greedy(c, axis));
}

function node(n: TreeNode, parent: string, icons: IconPaths, interact: Interact | undefined): HTMLElement {
  let e: HTMLElement;
  switch (n.type) {
    case "VStack":
    case "HStack": {
      e = el("div", n.type === "VStack" ? "hm-vstack" : "hm-hstack");
      e.style.gap = `${num(n, "spacing") ?? DEFAULT_SPACING}px`;
      const a = str(n, "align");
      e.style.alignItems = n.type === "VStack"
        ? ({ center: "center", trailing: "flex-end" } as Record<string, string>)[a ?? ""] ?? "flex-start"
        : ({ top: "flex-start", bottom: "flex-end" } as Record<string, string>)[a ?? ""] ?? "center";
      for (const c of n.children) e.append(node(c, n.type, icons, interact));
      const along = parent === "HStack" ? "HStack" : "VStack";
      const across = along === "HStack" ? "VStack" : "HStack";
      if (greedy(n, along)) { e.style.flex = "1 1 auto"; e.style.minWidth = "0"; }
      if (greedy(n, across)) e.style.alignSelf = "stretch";
      break;
    }
    case "Text": {
      e = el("span", `hm-text hm-text-${str(n, "style") ?? "body"}`);
      const w = str(n, "weight");
      if (w) e.classList.add(`hm-weight-${w}`);
      e.classList.add(`hm-fg-${str(n, "color") ?? "primary"}`);
      const lines = num(n, "lineLimit");
      if (lines) { e.classList.add("hm-clamp"); e.style.setProperty("-webkit-line-clamp", String(lines)); }
      e.textContent = label(n);
      break;
    }
    case "Icon": {
      e = el("span", `hm-icon hm-fg-${str(n, "color") ?? "primary"}`);
      const size = num(n, "size") ?? 17;
      e.style.width = e.style.height = `${size}px`;
      const name = str(n, "name") ?? "";
      const svg = document.createElementNS(SVG, "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("aria-hidden", "true");
      const path = document.createElementNS(SVG, "path");
      const d = icons[name];
      if (d) path.setAttribute("d", d);
      else { e.classList.add("hm-icon-unknown"); e.title = `${name} (not bundled)`; path.setAttribute("d", icons["mdi:help-circle-outline"] ?? ""); }
      svg.append(path);
      e.append(svg);
      break;
    }
    case "Button": {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `hm-button hm-button-${str(n, "variant") ?? "plain"}`;
      b.textContent = label(n);
      b.disabled = n.props.disabled === true || !interact;
      b.setAttribute("aria-label", str(n, "accessibilityLabel") ?? label(n));
      b.addEventListener("click", () => interact?.press(n));
      e = b;
      break;
    }
    case "Toggle": {
      const t = document.createElement("input");
      t.type = "checkbox";
      t.setAttribute("role", "switch");
      t.className = "hm-toggle";
      t.checked = n.props.value === true;
      t.disabled = n.props.disabled === true || !interact;
      t.setAttribute("aria-label", str(n, "accessibilityLabel") ?? "");
      t.addEventListener("change", () => interact?.toggle(n, t.checked));
      e = t;
      break;
    }
    case "Spacer": {
      e = el("span", "hm-spacer");
      const min = num(n, "minLength") ?? DEFAULT_SPACING;
      if (parent === "HStack") e.style.minWidth = `${min}px`; else e.style.minHeight = `${min}px`;
      return e;
    }
    default:
      e = el("span", "hm-unknown");
      e.textContent = n.type;
  }
  // Fixed order like the app: padding → background → opacity.
  const pad = num(n, "padding");
  if (pad !== undefined) e.style.padding = `${pad}px`;
  const bg = str(n, "background");
  if (bg && bg !== "none") e.classList.add("hm-bg", `hm-bg-${bg}`);
  const radius = num(n, "cornerRadius");
  if (radius !== undefined) e.style.borderRadius = `${radius}px`;
  const op = num(n, "opacity");
  if (op !== undefined) e.style.opacity = String(op);
  return e;
}
