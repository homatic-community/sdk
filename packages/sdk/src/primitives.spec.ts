/**
 * The primitives a plugin can render, with their props. This object is the single source of truth:
 * the TypeScript prop types below are derived from it, and `scripts/gen-schemas.mjs` turns it into
 * `primitives.schema.json`, which the app validates every op against and the docs are generated from.
 */
import { LIMITS } from "./limits.ts";

export const COLOR_TOKENS = ["primary", "secondary", "accent", "on", "off", "success", "warning", "error"] as const;

/** A `color` prop: a token, or `#rrggbb` / `#rrggbbaa` (alpha last). */
export const HEX_COLOR_PATTERN = "^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$";

/**
 * The shape of a `data` prop: a small JSON-Schema subset (the generated schema is valid JSON Schema).
 * Objects are closed (no extra keys); arrays are bounded; a `nullable` number also accepts `null` (a gap).
 */
export type DataShape =
  | { type: "number"; min?: number; max?: number; nullable?: boolean }
  | { type: "string"; maxLength: number; pattern?: string }
  | { type: "boolean" }
  | { type: "color" }
  | { type: "enum"; values: readonly string[] }
  | { type: "array"; items: DataShape; maxItems: number }
  | { type: "object"; properties: Readonly<Record<string, DataShape>>; required?: readonly string[] };

export type PropSpec =
  | { kind: "number"; min: number; max: number; doc: string }
  /** `pattern` (anchored, ASCII-only regex) must match the whole string. */
  | { kind: "string"; maxLength: number; pattern?: string; doc: string }
  | { kind: "enum"; values: readonly string[]; doc: string }
  | { kind: "boolean"; doc: string }
  | { kind: "callback"; payload: string; doc: string }
  /** A colour token, `#rrggbb[aa]`, or one of `extra` (e.g. `"none"`). */
  | { kind: "color"; extra?: readonly string[]; doc: string }
  /**
   * Structured JSON checked against `shape`. Its JSON is capped by `maxBytes` and does NOT count toward
   * `maxPropBytes`. `total`: the summed length of every array under key `total.key` must stay ≤ `total.max`.
   */
  | { kind: "data"; maxBytes: number; shape: DataShape; total?: { key: string; max: number }; doc: string };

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
  background: { kind: "color", extra: ["none"], doc: "Background fill, drawn at `backgroundOpacity`." },
  backgroundOpacity: { kind: "number", min: 0, max: 1, doc: "Opacity of the background fill (default 0.15)." },
  cornerRadius: { kind: "number", min: 0, max: 24, doc: "Corner radius of the background and border, in points." },
  borderColor: { kind: "color", doc: "Border colour (needs `borderWidth`)." },
  borderWidth: { kind: "number", min: 0, max: 8, doc: "Border width, in points." },
  width: { kind: "number", min: 0, max: 1000, doc: "Fixed width, in points." },
  height: { kind: "number", min: 0, max: 1000, doc: "Fixed height, in points." },
  fillWidth: { kind: "boolean", doc: "Take all the width offered." },
  fillHeight: { kind: "boolean", doc: "Take all the height offered." },
  offsetX: { kind: "number", min: -1000, max: 1000, doc: "Horizontal shift in points (doesn't affect layout; e.g. inside a ZStack)." },
  offsetY: { kind: "number", min: -1000, max: 1000, doc: "Vertical shift in points (doesn't affect layout)." },
  opacity: { kind: "number", min: 0, max: 1, doc: "Opacity of the whole element." },
} as const satisfies Record<string, PropSpec>;

const a11y = { kind: "string", maxLength: 200, doc: "VoiceOver label." } as const satisfies PropSpec;
const disabled = { kind: "boolean", doc: "Greys the control out and ignores input." } as const satisfies PropSpec;
const ALIGN9 = ["topLeading", "top", "topTrailing", "leading", "center", "trailing", "bottomLeading", "bottom", "bottomTrailing"] as const;

/** The SVG path commands `Path` accepts (absolute and relative M/L/H/V/C/Q/A/Z), numbers and separators. */
export const PATH_D_PATTERN = "^[MLHVCQAZmlhvcqaz0-9eE.,+\\- \\n]*$";
/**
 * `ChildCard.configPath` / `useTemplate`: a key, then `.key` / `[index]` steps, into the plugin's own card config.
 * Keys that aren't identifiers (`Not home`, `title-card`) go in quotes: `states["Not home"]`, `["title-card"]`.
 */
export const CONFIG_PATH_PATTERN = "^([A-Za-z_][A-Za-z0-9_]{0,63}|\\[\"[^\"\\\\]{1,64}\"\\])(\\.[A-Za-z_][A-Za-z0-9_]{0,63}|\\[[0-9]{1,3}\\]|\\[\"[^\"\\\\]{1,64}\"\\])*$";

/** `Image.frigateEvent`: `<instance_id>/<event_id>` (Frigate's MQTT client id and an event id like `1734950000.123-abc12`). */
export const FRIGATE_EVENT_PATTERN = "^[A-Za-z0-9_-]{1,64}/[A-Za-z0-9._-]{1,80}$";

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
      size: { kind: "number", min: 8, max: 96, doc: "Point size (overrides the style's size, still scales with Dynamic Type)." },
      weight: { kind: "enum", values: ["regular", "medium", "semibold", "bold"], doc: "Font weight." },
      monospacedDigit: { kind: "boolean", doc: "Fixed-width digits (counters, clocks)." },
      alignment: { kind: "enum", values: ["leading", "center", "trailing"], doc: "Alignment of multi-line text." },
      color: { kind: "color", doc: "Text colour." },
      lineLimit: { kind: "number", min: 1, max: 10, doc: "Maximum number of lines." },
      ...style,
    },
  },
  Icon: {
    status: "stable", since: "0.1",
    doc: "An icon by `prefix:name`. `mdi:*` draws Material Design Icons 7.4 (the same glyphs in the app and the storybook); other sets (`phu:`, `fapro:`, …) draw from the host's icon sets, with a fallback glyph when unknown.",
    children: "none",
    props: {
      name: { kind: "string", maxLength: 64, doc: "Icon name, e.g. `mdi:lightbulb`." },
      size: { kind: "number", min: 8, max: 64, doc: "Point size." },
      color: { kind: "color", doc: "Icon colour." },
      ...style,
    },
  },
  Button: {
    status: "stable", since: "0.1", doc: "A tappable button; its children are the label text.", children: "text",
    props: {
      onPress: { kind: "callback", payload: "{}", doc: "Called on tap." },
      variant: { kind: "enum", values: ["plain", "bordered", "prominent"], doc: "Button style." },
      disabled: { kind: "boolean", doc: "Greys the button out and ignores taps." },
      accessibilityLabel: a11y,
      ...style,
    },
  },
  Toggle: {
    status: "stable", since: "0.1", doc: "A switch. The host flips it immediately and calls `onChange`; pass the new `value` back.", children: "none",
    props: {
      value: { kind: "boolean", doc: "Current value." },
      onChange: { kind: "callback", payload: "{ value: boolean }", doc: "Called with the new value." },
      disabled: { kind: "boolean", doc: "Greys the switch out." },
      accessibilityLabel: a11y,
      ...style,
    },
  },
  Spacer: {
    status: "stable", since: "0.1", doc: "Flexible space inside a stack.", children: "none",
    props: {
      minLength: { kind: "number", min: 0, max: 200, doc: "Minimum length, in points." },
    },
  },
  ZStack: {
    status: "experimental", since: "0.2", doc: "Layers children on top of each other (first child at the back). Shift a child with its `offsetX`/`offsetY`.", children: "nodes",
    props: {
      align: { kind: "enum", values: ALIGN9, doc: "Where children sit inside the stack." },
      ...style,
    },
  },
  ScrollView: {
    status: "experimental", since: "0.2", doc: "Scrolling content; children are stacked along `axis`.", children: "nodes",
    props: {
      axis: { kind: "enum", values: ["vertical", "horizontal"], doc: "Scroll direction (default vertical)." },
      spacing: { kind: "number", min: 0, max: 64, doc: "Gap between children, in points." },
      maxHeight: { kind: "number", min: 0, max: 2000, doc: "Height cap, in points; content scrolls beyond it." },
      showsIndicators: { kind: "boolean", doc: "Show scroll indicators." },
      ...style,
    },
  },
  Pressable: {
    status: "experimental", since: "0.2", doc: "Makes its children tappable. `onTapLocation` reports where, relative to its own frame (0–1).", children: "nodes",
    props: {
      onPress: { kind: "callback", payload: "{}", doc: "Called on tap." },
      onLongPress: { kind: "callback", payload: "{}", doc: "Called on a long press." },
      onDoubleTap: { kind: "callback", payload: "{}", doc: "Called on a double tap (delays `onPress` while set)." },
      onTapLocation: { kind: "callback", payload: "{ x: number; y: number }", doc: "Called on tap with the point, 0–1 from the top-left corner (maps, floor plans)." },
      onPressStart: { kind: "callback", payload: "{}", doc: "Called when a finger goes down on it (0.2.1); with `onPressEnd`, for remote buttons that repeat while held or momentary actions." },
      onPressEnd: { kind: "callback", payload: "{}", doc: "Called when the finger lifts or leaves (0.2.1), also after a long press." },
      onDragLocation: { kind: "callback", payload: "{ x: number; y: number; phase: \"changed\" | \"ended\" }", doc: "Called while a finger drags over it (throttled by the host) with the point, 0–1 (may run past 0–1 outside the frame), then once with `phase: \"ended\"` on release (dials, colour wheels; 0.2.1)." },
      disabled,
      accessibilityLabel: a11y,
      ...style,
    },
  },
  Swipe: {
    status: "experimental", since: "0.2", doc: "Reports directional swipes over its children (touchpads, remotes).", children: "nodes",
    props: {
      onSwipe: { kind: "callback", payload: "{ direction: \"up\" | \"down\" | \"left\" | \"right\" }", doc: "Called once per swipe." },
      onPress: { kind: "callback", payload: "{}", doc: "Called on a tap (e.g. touchpad select)." },
      disabled,
      accessibilityLabel: a11y,
      ...style,
    },
  },
  Pager: {
    status: "experimental", since: "0.2.5",
    doc: "A native-owned pager: each child is a page; the host moves the pages under the finger, snaps to one and calls `onIndexChange`. Pass the new `index` back; a changed `index` slides there.",
    children: "nodes",
    props: {
      index: { kind: "number", min: 0, max: 100, doc: "The current page (first visible one with `pagesVisible`)." },
      onIndexChange: { kind: "callback", payload: "{ index: number }", doc: "Called once when a drag settles on another page." },
      axis: { kind: "enum", values: ["horizontal", "vertical"], doc: "Paging direction (default horizontal)." },
      pagesVisible: { kind: "number", min: 1, max: 6, doc: "Pages side by side (carousel); snaps one page at a time (default 1)." },
      spacing: { kind: "number", min: 0, max: 64, doc: "Gap between pages, in points." },
      loop: { kind: "boolean", doc: "Dragging past the last page continues with the first, and back (needs 2+ pages, `pagesVisible` 1)." },
      disabled,
      accessibilityLabel: a11y,
      ...style,
    },
  },
  Slider: {
    status: "experimental", since: "0.2",
    doc: "A native-owned slider: the host moves it under the finger, calls `onChange` throttled while dragging and `onEnd` on release. Pass the new `value` back.",
    children: "none",
    props: {
      value: { kind: "number", min: -1e6, max: 1e6, doc: "Current value." },
      min: { kind: "number", min: -1e6, max: 1e6, doc: "Lower bound (default 0)." },
      max: { kind: "number", min: -1e6, max: 1e6, doc: "Upper bound (default 1)." },
      step: { kind: "number", min: 0, max: 1e6, doc: "Step; 0 = continuous." },
      onChange: { kind: "callback", payload: "{ value: number }", doc: "Called while dragging (throttled by the host)." },
      onEnd: { kind: "callback", payload: "{ value: number }", doc: "Called once on release with the final value." },
      orientation: { kind: "enum", values: ["horizontal", "vertical"], doc: "Direction (default horizontal)." },
      color: { kind: "color", doc: "Fill colour of the active track." },
      trackStyle: { kind: "enum", values: ["plain", "colorTemperature", "hue", "brightness", "gradient"], doc: "Track drawing: plain, a light preset, or `gradient`." },
      gradient: {
        kind: "data", maxBytes: 512, doc: "Colours of the `gradient` track, start to end.",
        shape: { type: "array", maxItems: 8, items: { type: "color" } },
      },
      thickness: { kind: "number", min: 2, max: 480, doc: "Track thickness, in points (tall sliders as in bubble-card; up to a whole card's size, 0.2.1)." },
      thumb: { kind: "boolean", doc: "Draw the knob (default true). Without it the track is a fill bar the finger drags, like slider-button-card (0.2.2)." },
      disabled,
      accessibilityLabel: a11y,
      ...style,
    },
  },
  Picker: {
    status: "experimental", since: "0.2", doc: "Choose one of `options`. The host shows the pick immediately and calls `onChange`; pass the new `value` back.", children: "none",
    props: {
      value: { kind: "string", maxLength: 64, doc: "The selected option's value." },
      options: {
        kind: "data", maxBytes: 8192, doc: "The options, at most 50.",
        shape: {
          type: "array", maxItems: LIMITS.maxPickerOptions,
          items: {
            type: "object", required: ["value", "label"],
            properties: {
              value: { type: "string", maxLength: 64 },
              label: { type: "string", maxLength: 64 },
              icon: { type: "string", maxLength: 64 },
            },
          },
        },
      },
      style: { kind: "enum", values: ["menu", "segmented", "wheel"], doc: "Presentation (default menu)." },
      onChange: { kind: "callback", payload: "{ value: string }", doc: "Called with the picked value." },
      disabled,
      accessibilityLabel: a11y,
      ...style,
    },
  },
  DatePicker: {
    status: "experimental", since: "0.2",
    doc: "Date/time input. Values are local wall-clock strings: `HH:MM`, `YYYY-MM-DD` or `YYYY-MM-DDTHH:MM`, by `mode`.",
    children: "none",
    props: {
      mode: { kind: "enum", values: ["time", "date", "datetime"], doc: "What is picked (default datetime)." },
      value: { kind: "string", maxLength: 19, pattern: "^([0-9]{4}-[0-9]{2}-[0-9]{2})?(T?[0-9]{2}:[0-9]{2}(:[0-9]{2})?)?$", doc: "Current value." },
      onChange: { kind: "callback", payload: "{ value: string }", doc: "Called with the new value (same format)." },
      style: { kind: "enum", values: ["compact", "wheel", "graphical"], doc: "Presentation (default compact)." },
      disabled,
      accessibilityLabel: a11y,
      ...style,
    },
  },
  TextField: {
    status: "experimental", since: "0.2", doc: "Native text input. `pin` is a secure number pad (alarm codes): the text never shows.", children: "none",
    props: {
      value: { kind: "string", maxLength: 1000, doc: "Current text." },
      placeholder: { kind: "string", maxLength: 200, doc: "Shown while empty." },
      keyboard: { kind: "enum", values: ["text", "number", "pin"], doc: "Keyboard (default text)." },
      maxLength: { kind: "number", min: 1, max: 1000, doc: "Maximum characters." },
      onChange: { kind: "callback", payload: "{ value: string }", doc: "Called as the text changes (throttled)." },
      onSubmit: { kind: "callback", payload: "{ value: string }", doc: "Called on return / done." },
      disabled,
      accessibilityLabel: a11y,
      ...style,
    },
  },
  Progress: {
    status: "experimental", since: "0.2", doc: "A linear bar or a ring showing `value` (0–1).", children: "none",
    props: {
      value: { kind: "number", min: 0, max: 1, doc: "Fraction done." },
      kind: { kind: "enum", values: ["linear", "circular"], doc: "Shape (default linear)." },
      color: { kind: "color", doc: "Fill colour." },
      trackColor: { kind: "color", doc: "Colour of the unfilled track." },
      thickness: { kind: "number", min: 1, max: 32, doc: "Bar / ring thickness, in points." },
      segments: {
        kind: "data", maxBytes: 1024, doc: "Coloured ranges drawn on the track (gauge severities).",
        shape: {
          type: "array", maxItems: 16,
          items: {
            type: "object", required: ["from", "to", "color"],
            properties: { from: { type: "number", min: 0, max: 1 }, to: { type: "number", min: 0, max: 1 }, color: { type: "color" } },
          },
        },
      },
      accessibilityLabel: a11y,
      ...style,
    },
  },
  Path: {
    status: "experimental", since: "0.2",
    doc: "A vector shape from an SVG `d` subset (M/L/H/V/C/Q/A/Z), scaled from `viewBox` into its frame. `flowSpeed` animates the dash natively (energy flows) without JS ticks.",
    children: "none",
    props: {
      d: {
        kind: "data", maxBytes: LIMITS.maxPathBytes + 2, doc: "Path data, at most 8 KB.",
        shape: { type: "string", maxLength: LIMITS.maxPathBytes, pattern: PATH_D_PATTERN },
      },
      viewBox: { kind: "string", maxLength: 64, pattern: "^-?[0-9.]+[ ,]+-?[0-9.]+[ ,]+[0-9.]+[ ,]+[0-9.]+$", doc: "`minX minY width height` (default `0 0 100 100`)." },
      fill: { kind: "color", extra: ["none"], doc: "Fill colour (default none)." },
      stroke: { kind: "color", extra: ["none"], doc: "Stroke colour (default none)." },
      strokeWidth: { kind: "number", min: 0, max: 64, doc: "Stroke width, in viewBox units." },
      lineCap: { kind: "enum", values: ["butt", "round", "square"], doc: "Stroke ends." },
      lineJoin: { kind: "enum", values: ["miter", "round", "bevel"], doc: "Stroke corners." },
      trimStart: { kind: "number", min: 0, max: 1, doc: "Draw the stroke from this fraction of the length." },
      trimEnd: { kind: "number", min: 0, max: 1, doc: "Draw the stroke up to this fraction of the length." },
      dash: {
        kind: "data", maxBytes: 256, doc: "Dash pattern (dash, gap, …) in viewBox units.",
        shape: { type: "array", maxItems: 8, items: { type: "number", min: 0, max: 1000 } },
      },
      flowSpeed: { kind: "number", min: -1000, max: 1000, doc: "Dash movement in viewBox units per second (negative = backwards)." },
      accessibilityLabel: a11y,
      ...style,
    },
  },
  Chart: {
    status: "experimental", since: "0.2", doc: "A native chart (Swift Charts). At most 8 series and 2000 points in total.", children: "none",
    props: {
      kind: { kind: "enum", values: ["line", "area", "bar", "step", "scatter", "heatStrip"], doc: "Mark type for series without their own `kind` (default line)." },
      series: {
        kind: "data", maxBytes: LIMITS.maxChartBytes, total: { key: "y", max: LIMITS.maxChartPoints },
        doc: "The data: `y` values (null = gap) and optional `x` (same length; numbers, epoch ms with `xKind: \"time\"`).",
        shape: {
          type: "array", maxItems: LIMITS.maxChartSeries,
          items: {
            type: "object", required: ["y"],
            properties: {
              name: { type: "string", maxLength: 64 },
              color: { type: "color" },
              kind: { type: "enum", values: ["line", "area", "bar", "step", "scatter", "heatStrip"] },
              x: { type: "array", maxItems: LIMITS.maxChartPoints, items: { type: "number" } },
              y: { type: "array", maxItems: LIMITS.maxChartPoints, items: { type: "number", nullable: true } },
            },
          },
        },
      },
      xKind: { kind: "enum", values: ["index", "time"], doc: "How `x` is read (default index; `time` = epoch ms)." },
      yMin: { kind: "number", min: -1e9, max: 1e9, doc: "Lower end of the y axis (default: from data)." },
      yMax: { kind: "number", min: -1e9, max: 1e9, doc: "Upper end of the y axis (default: from data)." },
      thresholds: {
        kind: "data", maxBytes: 1024, doc: "Horizontal rules (or colour bands for `heatStrip`).",
        shape: {
          type: "array", maxItems: 8,
          items: {
            type: "object", required: ["value"],
            properties: { value: { type: "number" }, color: { type: "color" }, label: { type: "string", maxLength: 32 } },
          },
        },
      },
      axes: { kind: "enum", values: ["none", "x", "y", "both"], doc: "Which axes are drawn (default both)." },
      smooth: { kind: "boolean", doc: "Curved lines (Catmull-Rom)." },
      lineWidth: { kind: "number", min: 0.5, max: 8, doc: "Line width, in points." },
      onSelect: { kind: "callback", payload: "{ series: number; index: number }", doc: "Called when the user scrubs or taps a point." },
      accessibilityLabel: a11y,
      ...style,
    },
  },
  Image: {
    status: "experimental", since: "0.2",
    doc: "An image the host loads (plugins never fetch): a readable entity's picture (`entity_picture`, media artwork; a camera snapshot needs the camera to be granted), or a `/local/…` file. Size-capped by the host.",
    children: "none",
    props: {
      entity: { kind: "string", maxLength: 255, doc: "Entity whose picture is shown (must be readable)." },
      path: { kind: "string", maxLength: 256, pattern: "^/local/(?!.*\\.\\.)[A-Za-z0-9._~/-]+$", doc: "A file under HA's `/local/` (no `..`, no escapes)." },
      contentMode: { kind: "enum", values: ["fit", "fill"], doc: "Scaling into the frame (default fit)." },
      refreshSeconds: { kind: "number", min: 0, max: 3600, doc: "Reload interval for camera snapshots (0 = never; host minimum 5)." },
      live: { kind: "boolean", doc: "Plays a granted camera `entity`'s live stream (HLS, else MJPEG; muted) instead of snapshots (0.2.2)." },
      frigateEvent: { kind: "string", maxLength: 160, pattern: FRIGATE_EVENT_PATTERN, doc: "A Frigate event `<instance_id>/<event_id>` the `frigate` profile returned to this card; shows `frigateMedia` instead of `entity`/`path` (0.2.2)." },
      frigateMedia: { kind: "enum", values: ["thumbnail", "snapshot", "clip"], doc: "What of `frigateEvent` is shown: thumbnail (default), snapshot, or the clip played with controls (0.2.2)." },
      accessibilityLabel: a11y,
      ...style,
    },
  },
  RadarMap: {
    status: "experimental", since: "0.2.2",
    doc: "A weather radar map the host draws (Apple Maps with RainViewer's past radar frames, animated). Needs manifest `permissions.weatherRadar`; without it the host shows a placeholder. The centre defaults to the Home Assistant home location, which the plugin never learns.",
    children: "none",
    props: {
      latitude: { kind: "number", min: -90, max: 90, doc: "Map centre latitude (default: HA home; needs `longitude` too)." },
      longitude: { kind: "number", min: -180, max: 180, doc: "Map centre longitude (default: HA home)." },
      zoom: { kind: "number", min: 1, max: 12, doc: "Zoom level, web-map style (default 7; radar tiles stop at 7, the map keeps zooming)." },
      mapStyle: { kind: "enum", values: ["auto", "light", "dark", "satellite", "hybrid"], doc: "Base map (default auto: follows light/dark mode)." },
      colorScheme: { kind: "enum", values: ["original", "universalBlue", "titan", "twc", "meteored", "nexrad", "rainbow", "darkSky"], doc: "RainViewer colour scheme (default universalBlue). Since 2025 RainViewer serves Universal Blue for every scheme; the others are kept for old configs." },
      smooth: { kind: "boolean", doc: "Smoothed radar (default true)." },
      snow: { kind: "boolean", doc: "Show snow in its own colours." },
      frames: { kind: "number", min: 1, max: 13, doc: "Past frames animated, newest last (default 5; 10 minutes apart)." },
      frameMs: { kind: "number", min: 100, max: 5000, doc: "Delay between frames (default 500 ms)." },
      restartMs: { kind: "number", min: 0, max: 10000, doc: "Pause on the newest frame before restarting (default 1000 ms)." },
      startPaused: { kind: "boolean", doc: "Start paused on the newest frame (still refreshed as new radar arrives)." },
      radarOpacity: { kind: "number", min: 0, max: 1, doc: "Radar layer opacity (default 1)." },
      interactive: { kind: "boolean", doc: "Pan and pinch-zoom (default true; false = static map)." },
      scroll: { kind: "boolean", doc: "Pan by dragging (default true; false keeps pinch-zoom so the page scrolls past the map)." },
      homeMarker: { kind: "boolean", doc: "A marker on the HA home location." },
      markers: { kind: "data", maxBytes: 2048, doc: "Extra markers (e.g. a granted person's position).", shape: {
        type: "array", maxItems: 16,
        items: {
          type: "object", required: ["latitude", "longitude"],
          properties: { latitude: { type: "number", min: -90, max: 90 }, longitude: { type: "number", min: -180, max: 180 }, icon: { type: "string", maxLength: 64 }, color: { type: "color" }, label: { type: "string", maxLength: 32 } },
        },
      } },
      showPlayback: { kind: "boolean", doc: "Play/pause and step buttons." },
      showProgress: { kind: "boolean", doc: "A frame timeline under the map (tap a segment to show that frame)." },
      showZoom: { kind: "boolean", doc: "Zoom in/out buttons." },
      showTimestamp: { kind: "boolean", doc: "The shown frame's time (default true)." },
      showRecenter: { kind: "boolean", doc: "A button back to the configured centre and zoom." },
      showScale: { kind: "boolean", doc: "A distance scale." },
      showRange: { kind: "boolean", doc: "Range rings around the first marker, else the centre (50/100/150/200 km, or miles with `rangeUnit`)." },
      rangeUnit: { kind: "enum", values: ["km", "mi"], doc: "Unit of the range rings (default km)." },
      accessibilityLabel: a11y,
      ...style,
    },
  },
  Modal: {
    status: "experimental", since: "0.2",
    doc: "A host sheet with its children as content while `presented`. The host only opens it right after a user tap in the card; closing (swipe or close button) calls `onDismiss`: set `presented` back to false.",
    children: "nodes",
    props: {
      presented: { kind: "boolean", doc: "Whether the sheet is open." },
      title: { kind: "string", maxLength: 100, doc: "Sheet title." },
      onDismiss: { kind: "callback", payload: "{}", doc: "Called when the user closes the sheet." },
    },
  },
  ChildCard: {
    status: "experimental", since: "0.2",
    doc: "A card from the plugin's **own** config (e.g. `cards[2]`), rendered natively by the host with that card's own permissions. Plugins pick a config subtree; they can't build new cards. With `as: \"row\"` (0.2.1) the subtree is an entities-card row instead: an entity id, `{entity, …}` or a row `{type, …}`.",
    children: "none",
    props: {
      configPath: { kind: "string", maxLength: 256, pattern: CONFIG_PATH_PATTERN, doc: "Path into the card config, e.g. `cards[2]`, `card` or `states[\"Not home\"]`." },
      as: { kind: "enum", values: ["card", "row"], doc: "What the subtree is: a card (default) or an entities-card row (0.2.2)." },
      overrides: {
        kind: "data", maxBytes: 32768,
        shape: { type: "array", maxItems: 128, items: { type: "object", properties: { path: { type: "string", maxLength: 256, pattern: CONFIG_PATH_PATTERN }, json: { type: "string", maxLength: 8192 } }, required: ["path", "json"] } },
        doc: "Values (JSON) replacing **templated** strings of the subtree (0.2.3), for config-template-card: `path` is relative to `configPath` and must lead to a string containing `${`. The host drops an override that leads elsewhere, passes through an action key (`tap_action`, `action`, `perform_action`, `service`, `data`, `target`, …), holds such a key, or names an entity id the card can't read.",
      },
      ...style,
    },
  },
} as const satisfies Record<string, PrimitiveSpec>;

/** Documented but not available yet: the host rejects them. */
export const PLANNED_PRIMITIVES: Readonly<Record<string, string>> = {};

export type PrimitiveName = keyof typeof PRIMITIVES;
