/**
 * The primitives a plugin can render, with their props. This object is the single source of truth:
 * the TypeScript prop types below are derived from it, and `scripts/gen-schemas.mjs` turns it into
 * `primitives.schema.json`, which the app validates every op against and the docs are generated from.
 */
export const COLOR_TOKENS = ["primary", "secondary", "accent", "on", "off", "success", "warning", "error"] as const;

type PropSpec =
  | { kind: "number"; min: number; max: number; doc: string }
  | { kind: "string"; maxLength: number; doc: string }
  | { kind: "enum"; values: readonly string[]; doc: string }
  | { kind: "boolean"; doc: string }
  | { kind: "callback"; payload: string; doc: string };

export interface PrimitiveSpec {
  status: "stable" | "experimental" | "planned";
  since: string;
  doc: string;
  /** What may be nested inside: nothing, text only (strings), or other primitives. */
  children: "none" | "text" | "nodes";
  props: Record<string, PropSpec>;
}

const style = {
  padding: { kind: "number", min: 0, max: 32, doc: "Inner padding on all sides, in points." },
  background: { kind: "enum", values: ["none", ...COLOR_TOKENS], doc: "Background fill (a theme colour token, drawn at low opacity)." },
  cornerRadius: { kind: "number", min: 0, max: 24, doc: "Corner radius of the background, in points." },
  opacity: { kind: "number", min: 0, max: 1, doc: "Opacity of the whole element." },
} as const satisfies Record<string, PropSpec>;

export const PRIMITIVES = {
  VStack: {
    status: "stable", since: "0.1", doc: "Lays children out vertically.", children: "nodes",
    props: {
      spacing: { kind: "number", min: 0, max: 64, doc: "Gap between children, in points." },
      align: { kind: "enum", values: ["leading", "center", "trailing"], doc: "Horizontal alignment of children." },
      ...style,
    },
  },
  HStack: {
    status: "stable", since: "0.1", doc: "Lays children out horizontally.", children: "nodes",
    props: {
      spacing: { kind: "number", min: 0, max: 64, doc: "Gap between children, in points." },
      align: { kind: "enum", values: ["top", "center", "bottom"], doc: "Vertical alignment of children." },
      ...style,
    },
  },
  Text: {
    status: "stable", since: "0.1", doc: "Plain text. Children are strings; never rendered as markdown.", children: "text",
    props: {
      style: { kind: "enum", values: ["title", "headline", "body", "subheadline", "caption"], doc: "Type style (Dynamic Type)." },
      weight: { kind: "enum", values: ["regular", "medium", "semibold", "bold"], doc: "Font weight." },
      color: { kind: "enum", values: COLOR_TOKENS, doc: "Text colour token." },
      lineLimit: { kind: "number", min: 1, max: 10, doc: "Maximum number of lines." },
      ...style,
    },
  },
  Icon: {
    status: "stable", since: "0.1", doc: "A Material Design Icon (`mdi:*`) drawn with the app's SF Symbol mapping.", children: "none",
    props: {
      name: { kind: "string", maxLength: 64, doc: "Icon name, e.g. `mdi:lightbulb`." },
      size: { kind: "number", min: 8, max: 64, doc: "Point size." },
      color: { kind: "enum", values: COLOR_TOKENS, doc: "Icon colour token." },
      ...style,
    },
  },
  Button: {
    status: "stable", since: "0.1", doc: "A tappable button; its children are the label text.", children: "text",
    props: {
      onPress: { kind: "callback", payload: "{}", doc: "Called on tap." },
      variant: { kind: "enum", values: ["plain", "bordered", "prominent"], doc: "Button style." },
      disabled: { kind: "boolean", doc: "Greys the button out and ignores taps." },
      accessibilityLabel: { kind: "string", maxLength: 200, doc: "VoiceOver label." },
      ...style,
    },
  },
  Toggle: {
    status: "stable", since: "0.1", doc: "A switch. The host flips it immediately and calls `onChange`; pass the new `value` back.", children: "none",
    props: {
      value: { kind: "boolean", doc: "Current value." },
      onChange: { kind: "callback", payload: "{ value: boolean }", doc: "Called with the new value." },
      disabled: { kind: "boolean", doc: "Greys the switch out." },
      accessibilityLabel: { kind: "string", maxLength: 200, doc: "VoiceOver label." },
      ...style,
    },
  },
  Spacer: {
    status: "stable", since: "0.1", doc: "Flexible space inside a stack.", children: "none",
    props: {
      minLength: { kind: "number", min: 0, max: 200, doc: "Minimum length, in points." },
    },
  },
} as const satisfies Record<string, PrimitiveSpec>;

/** Documented but not available yet: the host rejects them. */
export const PLANNED_PRIMITIVES = {
  ZStack: "Overlapping layout with absolute positioning.",
  Path: "Vector shapes from an SVG `d` subset (D-pads, gauges).",
  Slider: "Native-owned drag with throttled `onChange` and `onEnd`.",
  Image: "Host-loaded images from HA (size-capped).",
  Modal: "Full-screen host sheet (e.g. editors).",
  ScrollView: "Scrolling list content.",
  TextField: "Text input.",
  Picker: "Option menus.",
} as const;

export type PrimitiveName = keyof typeof PRIMITIVES;
