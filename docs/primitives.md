# Primitives

> **Status:** see each primitive · Available since: SDK 0.1 (0.2 for the experimental ones), protocol 1

Plugins render only these components. Import them from `@homatic/sdk`. The app validates every prop against
[`primitives.schema.json`](../dist/primitives.schema.json), which is generated from
`packages/sdk/src/primitives.spec.ts`: wrong types, values out of range, unknown props or unknown primitives
fail the card with an error state (in tests: an exception).

- Text goes **only** inside `Text` (and `Button` labels) as strings or numbers. It is never parsed as markdown
  or HTML and is cut at 1000 characters.
- Callbacks (`onPress`, `onChange`) are functions; the renderer replaces them with callback ids. Changing a
  callback between renders is cheap.
- Use `key` for lists, as in React.
- All of a node's props together are capped at `maxPropBytes` (2 KB) of JSON, **except** `data` props (below).

```tsx
<VStack spacing={8} align="leading" padding={12} background="accent" cornerRadius={12}>
  <Text style="headline">Living room</Text>
  <HStack spacing={8}>
    <Icon name="mdi:thermometer" color="secondary" />
    <Text>21.5 °C</Text>
    <Spacer />
    <Button variant="bordered" onPress={() => {}}>Boost</Button>
  </HStack>
</VStack>
```

## Colours

A colour prop (`color`, `background`, `borderColor`, `fill`, `stroke`, …) takes a theme token (`primary`,
`accent`, `on`, …; they follow light/dark mode) or a hex value `#rrggbb` / `#rrggbbaa` (alpha last). Prefer
tokens; use hex for entity colours (`rgb_color`), gradients and brand colours. `background` and `fill`/`stroke`
also take `"none"`. `background` is drawn at `backgroundOpacity` (default 0.15, like the app's tinted tiles).

## Data props

Some props take structured JSON (`Chart.series`, `Picker.options`, `Progress.segments`, `Path.d`, `Path.dash`,
`Slider.gradient`, `Chart.thresholds`). Each has a fixed shape (closed objects, bounded arrays; shown in the
reference as e.g. `{ value: string; label: string; icon?: string }[≤50]`) and its own byte cap, which replaces
`maxPropBytes` for that prop. `Chart` allows at most 2000 points over all series.

## Layout and style

Every primitive but `Spacer`/`Modal` takes the common style props: `padding`, `background`, `backgroundOpacity`,
`cornerRadius`, `borderColor` + `borderWidth`, a fixed `width`/`height`, `fillWidth`/`fillHeight` (take the
space offered), `offsetX`/`offsetY` (shift without affecting layout; the way to position children inside a
`ZStack`) and `opacity`.

## Input primitives

`Toggle`, `Slider`, `Picker`, `DatePicker` and `TextField` are **native-owned**: the host updates them under the
user's finger immediately and reports the new value through `onChange` (`Slider`: throttled, plus `onEnd` on
release; `TextField`: plus `onSubmit`). Write the value back into state; if you don't, the host falls back to
your `value` after a few seconds. A `TextField` with `keyboard="pin"` is secure (for alarm codes).

`Pressable` and `Swipe` turn any content into a gesture surface: `onPress`, `onLongPress`, `onDoubleTap`,
`onTapLocation` (`{x, y}` from 0 to 1 over the element: vacuum maps, floor plans) and `onSwipe` (`{direction}`:
remote touchpads).

`Pager` pages through its children the way the phone does: the host moves them under the finger and snaps, and
slides on its own when you change `index` (pagination dots, auto-advance). Each page is laid out full width (or
`1/pagesVisible` of it); report-only `Swipe` is for touchpads, not for carousels.

## Shapes and charts

`Path` draws an SVG `d` subset (M/L/H/V/C/Q/A/Z, ≤ 8 KB) scaled from its `viewBox`. Use `trimStart`/`trimEnd`
for gauges and `dash` + `flowSpeed` for animated energy flows: the host animates natively, no JS timer. Build `d`
strings with the helpers exported from `@homatic/sdk` (plain JS, no protocol involved):

| Helper | Returns |
| --- | --- |
| `arcPath(cx, cy, r, startDeg, endDeg, { inner? })` | An arc (0° = 12 o'clock, clockwise), or a filled ring sector with `inner`. |
| `ringSegments(values, { cx, cy, r, inner?, start?, sweep?, gap? })` | Proportional donut / gauge segments with their `d`. |
| `polylinePath(points, { smooth?, close? })` | A line through `[x, y]` points; `null` breaks it; `smooth` = Catmull-Rom. |
| `sankeyLayout({ nodes, links }, { width, height, nodeWidth?, nodePadding? })` | Node boxes and link ribbons (`d`, or `centerline` + `width`). |
| `forceLayout({ nodes, links }, { width, height, iterations?, padding? })` | Deterministic force-directed positions scaled to fill the frame (network maps; keep n ≤ ~200; pin nodes with `fixed`). |

`Chart` is a native chart (Swift Charts in the app) for history, statistics and forecasts: line, area, bar,
step, scatter and heat strip, with thresholds and point selection (`onSelect`).

## Host-rendered content

- `Image` shows what the host loads: a readable entity's picture (`entity_picture`, media artwork, a camera
  snapshot if the camera is granted) or a `/local/…` file. Plugins never fetch images themselves. With `live`
  a granted camera plays its live stream (HLS, else MJPEG, muted; paused off screen); `frigateEvent` shows a
  Frigate event's thumbnail, snapshot or clip, for event ids the [`frigate`](permissions.md#frigate) profile
  returned to this card.
- `RadarMap` is a weather radar the host draws (Apple Maps + RainViewer frames, animated natively). It needs
  `permissions.weatherRadar`; centred on the HA home location unless `latitude`/`longitude` are given.
- `Modal` is a host sheet. It only opens right after a user tap in the card; when the user closes it,
  `onDismiss` fires and you set `presented` back to `false`.
- `ChildCard` renders a card taken from the plugin's **own** config by path (`cards[2]`, `card`,
  `sections[0].cards[1]`), natively and with that card's own permissions. A path that doesn't lead to an object
  with a `type` renders nothing. Plugins can't create cards, only pick config subtrees (stacks, tabs, expanders).
  `overrides` (SDK 0.2.3) lets a plugin fill in **templates the user wrote** (config-template-card's `${…}`): each
  override replaces one string of the subtree that contains `${`. Overrides can't touch action keys
  (`tap_action`, `perform_action`, `service`, `data`, `target`, …), can't add them, and can't name an entity the
  card can't read; the app drops those.

## Reference

<!-- generated:primitives -->
<!-- Do not edit: npm run docs:gen -->

### VStack

Status: **stable** · since SDK 0.1 · children: nodes

Lays children out vertically.

| Prop | Type | Meaning |
| --- | --- | --- |
| `spacing` | number (0–64) | Gap between children, in points. |
| `align` | `"leading"` \| `"center"` \| `"trailing"` | Horizontal alignment of children. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | colour or `"none"` | Background fill, drawn at `backgroundOpacity`. |
| `backgroundOpacity` | number (0–1) | Opacity of the background fill (default 0.15). |
| `cornerRadius` | number (0–24) | Corner radius of the background and border, in points. |
| `borderColor` | colour | Border colour (needs `borderWidth`). |
| `borderWidth` | number (0–8) | Border width, in points. |
| `width` | number (0–1000) | Fixed width, in points. |
| `height` | number (0–1000) | Fixed height, in points. |
| `fillWidth` | boolean | Take all the width offered. |
| `fillHeight` | boolean | Take all the height offered. |
| `offsetX` | number (-1000–1000) | Horizontal shift in points (doesn't affect layout; e.g. inside a ZStack). |
| `offsetY` | number (-1000–1000) | Vertical shift in points (doesn't affect layout). |
| `opacity` | number (0–1) | Opacity of the whole element. |

### HStack

Status: **stable** · since SDK 0.1 · children: nodes

Lays children out horizontally.

| Prop | Type | Meaning |
| --- | --- | --- |
| `spacing` | number (0–64) | Gap between children, in points. |
| `align` | `"top"` \| `"center"` \| `"bottom"` | Vertical alignment of children. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | colour or `"none"` | Background fill, drawn at `backgroundOpacity`. |
| `backgroundOpacity` | number (0–1) | Opacity of the background fill (default 0.15). |
| `cornerRadius` | number (0–24) | Corner radius of the background and border, in points. |
| `borderColor` | colour | Border colour (needs `borderWidth`). |
| `borderWidth` | number (0–8) | Border width, in points. |
| `width` | number (0–1000) | Fixed width, in points. |
| `height` | number (0–1000) | Fixed height, in points. |
| `fillWidth` | boolean | Take all the width offered. |
| `fillHeight` | boolean | Take all the height offered. |
| `offsetX` | number (-1000–1000) | Horizontal shift in points (doesn't affect layout; e.g. inside a ZStack). |
| `offsetY` | number (-1000–1000) | Vertical shift in points (doesn't affect layout). |
| `opacity` | number (0–1) | Opacity of the whole element. |

### Text

Status: **stable** · since SDK 0.1 · children: text

Plain text. Children are strings; never rendered as markdown.

| Prop | Type | Meaning |
| --- | --- | --- |
| `style` | `"title"` \| `"headline"` \| `"body"` \| `"subheadline"` \| `"caption"` | Type style (Dynamic Type). |
| `size` | number (8–96) | Point size (overrides the style's size, still scales with Dynamic Type). |
| `weight` | `"regular"` \| `"medium"` \| `"semibold"` \| `"bold"` | Font weight. |
| `monospacedDigit` | boolean | Fixed-width digits (counters, clocks). |
| `alignment` | `"leading"` \| `"center"` \| `"trailing"` | Alignment of multi-line text. |
| `color` | colour | Text colour. |
| `lineLimit` | number (1–10) | Maximum number of lines. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | colour or `"none"` | Background fill, drawn at `backgroundOpacity`. |
| `backgroundOpacity` | number (0–1) | Opacity of the background fill (default 0.15). |
| `cornerRadius` | number (0–24) | Corner radius of the background and border, in points. |
| `borderColor` | colour | Border colour (needs `borderWidth`). |
| `borderWidth` | number (0–8) | Border width, in points. |
| `width` | number (0–1000) | Fixed width, in points. |
| `height` | number (0–1000) | Fixed height, in points. |
| `fillWidth` | boolean | Take all the width offered. |
| `fillHeight` | boolean | Take all the height offered. |
| `offsetX` | number (-1000–1000) | Horizontal shift in points (doesn't affect layout; e.g. inside a ZStack). |
| `offsetY` | number (-1000–1000) | Vertical shift in points (doesn't affect layout). |
| `opacity` | number (0–1) | Opacity of the whole element. |

### Icon

Status: **stable** · since SDK 0.1 · children: none

An icon by `prefix:name`. `mdi:*` draws Material Design Icons 7.4 (the same glyphs in the app and the storybook); other sets (`phu:`, `fapro:`, …) draw from the host's icon sets, with a fallback glyph when unknown.

| Prop | Type | Meaning |
| --- | --- | --- |
| `name` | string (≤ 64) | Icon name, e.g. `mdi:lightbulb`. |
| `size` | number (8–64) | Point size. |
| `color` | colour | Icon colour. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | colour or `"none"` | Background fill, drawn at `backgroundOpacity`. |
| `backgroundOpacity` | number (0–1) | Opacity of the background fill (default 0.15). |
| `cornerRadius` | number (0–24) | Corner radius of the background and border, in points. |
| `borderColor` | colour | Border colour (needs `borderWidth`). |
| `borderWidth` | number (0–8) | Border width, in points. |
| `width` | number (0–1000) | Fixed width, in points. |
| `height` | number (0–1000) | Fixed height, in points. |
| `fillWidth` | boolean | Take all the width offered. |
| `fillHeight` | boolean | Take all the height offered. |
| `offsetX` | number (-1000–1000) | Horizontal shift in points (doesn't affect layout; e.g. inside a ZStack). |
| `offsetY` | number (-1000–1000) | Vertical shift in points (doesn't affect layout). |
| `opacity` | number (0–1) | Opacity of the whole element. |

### Button

Status: **stable** · since SDK 0.1 · children: text

A tappable button; its children are the label text.

| Prop | Type | Meaning |
| --- | --- | --- |
| `onPress` | callback → `{}` | Called on tap. |
| `variant` | `"plain"` \| `"bordered"` \| `"prominent"` | Button style. |
| `disabled` | boolean | Greys the button out and ignores taps. |
| `accessibilityLabel` | string (≤ 200) | VoiceOver label. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | colour or `"none"` | Background fill, drawn at `backgroundOpacity`. |
| `backgroundOpacity` | number (0–1) | Opacity of the background fill (default 0.15). |
| `cornerRadius` | number (0–24) | Corner radius of the background and border, in points. |
| `borderColor` | colour | Border colour (needs `borderWidth`). |
| `borderWidth` | number (0–8) | Border width, in points. |
| `width` | number (0–1000) | Fixed width, in points. |
| `height` | number (0–1000) | Fixed height, in points. |
| `fillWidth` | boolean | Take all the width offered. |
| `fillHeight` | boolean | Take all the height offered. |
| `offsetX` | number (-1000–1000) | Horizontal shift in points (doesn't affect layout; e.g. inside a ZStack). |
| `offsetY` | number (-1000–1000) | Vertical shift in points (doesn't affect layout). |
| `opacity` | number (0–1) | Opacity of the whole element. |

### Toggle

Status: **stable** · since SDK 0.1 · children: none

A switch. The host flips it immediately and calls `onChange`; pass the new `value` back.

| Prop | Type | Meaning |
| --- | --- | --- |
| `value` | boolean | Current value. |
| `onChange` | callback → `{ value: boolean }` | Called with the new value. |
| `disabled` | boolean | Greys the switch out. |
| `accessibilityLabel` | string (≤ 200) | VoiceOver label. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | colour or `"none"` | Background fill, drawn at `backgroundOpacity`. |
| `backgroundOpacity` | number (0–1) | Opacity of the background fill (default 0.15). |
| `cornerRadius` | number (0–24) | Corner radius of the background and border, in points. |
| `borderColor` | colour | Border colour (needs `borderWidth`). |
| `borderWidth` | number (0–8) | Border width, in points. |
| `width` | number (0–1000) | Fixed width, in points. |
| `height` | number (0–1000) | Fixed height, in points. |
| `fillWidth` | boolean | Take all the width offered. |
| `fillHeight` | boolean | Take all the height offered. |
| `offsetX` | number (-1000–1000) | Horizontal shift in points (doesn't affect layout; e.g. inside a ZStack). |
| `offsetY` | number (-1000–1000) | Vertical shift in points (doesn't affect layout). |
| `opacity` | number (0–1) | Opacity of the whole element. |

### Spacer

Status: **stable** · since SDK 0.1 · children: none

Flexible space inside a stack.

| Prop | Type | Meaning |
| --- | --- | --- |
| `minLength` | number (0–200) | Minimum length, in points. |

### ZStack

Status: **experimental** · since SDK 0.2 · children: nodes

Layers children on top of each other (first child at the back). Shift a child with its `offsetX`/`offsetY`.

| Prop | Type | Meaning |
| --- | --- | --- |
| `align` | `"topLeading"` \| `"top"` \| `"topTrailing"` \| `"leading"` \| `"center"` \| `"trailing"` \| `"bottomLeading"` \| `"bottom"` \| `"bottomTrailing"` | Where children sit inside the stack. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | colour or `"none"` | Background fill, drawn at `backgroundOpacity`. |
| `backgroundOpacity` | number (0–1) | Opacity of the background fill (default 0.15). |
| `cornerRadius` | number (0–24) | Corner radius of the background and border, in points. |
| `borderColor` | colour | Border colour (needs `borderWidth`). |
| `borderWidth` | number (0–8) | Border width, in points. |
| `width` | number (0–1000) | Fixed width, in points. |
| `height` | number (0–1000) | Fixed height, in points. |
| `fillWidth` | boolean | Take all the width offered. |
| `fillHeight` | boolean | Take all the height offered. |
| `offsetX` | number (-1000–1000) | Horizontal shift in points (doesn't affect layout; e.g. inside a ZStack). |
| `offsetY` | number (-1000–1000) | Vertical shift in points (doesn't affect layout). |
| `opacity` | number (0–1) | Opacity of the whole element. |

### ScrollView

Status: **experimental** · since SDK 0.2 · children: nodes

Scrolling content; children are stacked along `axis`.

| Prop | Type | Meaning |
| --- | --- | --- |
| `axis` | `"vertical"` \| `"horizontal"` | Scroll direction (default vertical). |
| `spacing` | number (0–64) | Gap between children, in points. |
| `maxHeight` | number (0–2000) | Height cap, in points; content scrolls beyond it. |
| `showsIndicators` | boolean | Show scroll indicators. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | colour or `"none"` | Background fill, drawn at `backgroundOpacity`. |
| `backgroundOpacity` | number (0–1) | Opacity of the background fill (default 0.15). |
| `cornerRadius` | number (0–24) | Corner radius of the background and border, in points. |
| `borderColor` | colour | Border colour (needs `borderWidth`). |
| `borderWidth` | number (0–8) | Border width, in points. |
| `width` | number (0–1000) | Fixed width, in points. |
| `height` | number (0–1000) | Fixed height, in points. |
| `fillWidth` | boolean | Take all the width offered. |
| `fillHeight` | boolean | Take all the height offered. |
| `offsetX` | number (-1000–1000) | Horizontal shift in points (doesn't affect layout; e.g. inside a ZStack). |
| `offsetY` | number (-1000–1000) | Vertical shift in points (doesn't affect layout). |
| `opacity` | number (0–1) | Opacity of the whole element. |

### Pressable

Status: **experimental** · since SDK 0.2 · children: nodes

Makes its children tappable. `onTapLocation` reports where, relative to its own frame (0–1).

| Prop | Type | Meaning |
| --- | --- | --- |
| `onPress` | callback → `{}` | Called on tap. |
| `onLongPress` | callback → `{}` | Called on a long press. |
| `onDoubleTap` | callback → `{}` | Called on a double tap (delays `onPress` while set). |
| `onTapLocation` | callback → `{ x: number; y: number }` | Called on tap with the point, 0–1 from the top-left corner (maps, floor plans). |
| `onPressStart` | callback → `{}` | Called when a finger goes down on it (0.2.1); with `onPressEnd`, for remote buttons that repeat while held or momentary actions. |
| `onPressEnd` | callback → `{}` | Called when the finger lifts or leaves (0.2.1), also after a long press. |
| `onDragLocation` | callback → `{ x: number; y: number; phase: "changed" | "ended" }` | Called while a finger drags over it (throttled by the host) with the point, 0–1 (may run past 0–1 outside the frame), then once with `phase: "ended"` on release (dials, colour wheels; 0.2.1). |
| `disabled` | boolean | Greys the control out and ignores input. |
| `accessibilityLabel` | string (≤ 200) | VoiceOver label. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | colour or `"none"` | Background fill, drawn at `backgroundOpacity`. |
| `backgroundOpacity` | number (0–1) | Opacity of the background fill (default 0.15). |
| `cornerRadius` | number (0–24) | Corner radius of the background and border, in points. |
| `borderColor` | colour | Border colour (needs `borderWidth`). |
| `borderWidth` | number (0–8) | Border width, in points. |
| `width` | number (0–1000) | Fixed width, in points. |
| `height` | number (0–1000) | Fixed height, in points. |
| `fillWidth` | boolean | Take all the width offered. |
| `fillHeight` | boolean | Take all the height offered. |
| `offsetX` | number (-1000–1000) | Horizontal shift in points (doesn't affect layout; e.g. inside a ZStack). |
| `offsetY` | number (-1000–1000) | Vertical shift in points (doesn't affect layout). |
| `opacity` | number (0–1) | Opacity of the whole element. |

### Swipe

Status: **experimental** · since SDK 0.2 · children: nodes

Reports directional swipes over its children (touchpads, remotes).

| Prop | Type | Meaning |
| --- | --- | --- |
| `onSwipe` | callback → `{ direction: "up" | "down" | "left" | "right" }` | Called once per swipe. |
| `onPress` | callback → `{}` | Called on a tap (e.g. touchpad select). |
| `disabled` | boolean | Greys the control out and ignores input. |
| `accessibilityLabel` | string (≤ 200) | VoiceOver label. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | colour or `"none"` | Background fill, drawn at `backgroundOpacity`. |
| `backgroundOpacity` | number (0–1) | Opacity of the background fill (default 0.15). |
| `cornerRadius` | number (0–24) | Corner radius of the background and border, in points. |
| `borderColor` | colour | Border colour (needs `borderWidth`). |
| `borderWidth` | number (0–8) | Border width, in points. |
| `width` | number (0–1000) | Fixed width, in points. |
| `height` | number (0–1000) | Fixed height, in points. |
| `fillWidth` | boolean | Take all the width offered. |
| `fillHeight` | boolean | Take all the height offered. |
| `offsetX` | number (-1000–1000) | Horizontal shift in points (doesn't affect layout; e.g. inside a ZStack). |
| `offsetY` | number (-1000–1000) | Vertical shift in points (doesn't affect layout). |
| `opacity` | number (0–1) | Opacity of the whole element. |

### Pager

Status: **experimental** · since SDK 0.2.5 · children: nodes

A native-owned pager: each child is a page; the host moves the pages under the finger, snaps to one and calls `onIndexChange`. Pass the new `index` back; a changed `index` slides there.

| Prop | Type | Meaning |
| --- | --- | --- |
| `index` | number (0–100) | The current page (first visible one with `pagesVisible`). |
| `onIndexChange` | callback → `{ index: number }` | Called once when a drag settles on another page. |
| `axis` | `"horizontal"` \| `"vertical"` | Paging direction (default horizontal). |
| `pagesVisible` | number (1–6) | Pages side by side (carousel); snaps one page at a time (default 1). |
| `spacing` | number (0–64) | Gap between pages, in points. |
| `loop` | boolean | Dragging past the last page continues with the first, and back (needs 2+ pages, `pagesVisible` 1). |
| `disabled` | boolean | Greys the control out and ignores input. |
| `accessibilityLabel` | string (≤ 200) | VoiceOver label. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | colour or `"none"` | Background fill, drawn at `backgroundOpacity`. |
| `backgroundOpacity` | number (0–1) | Opacity of the background fill (default 0.15). |
| `cornerRadius` | number (0–24) | Corner radius of the background and border, in points. |
| `borderColor` | colour | Border colour (needs `borderWidth`). |
| `borderWidth` | number (0–8) | Border width, in points. |
| `width` | number (0–1000) | Fixed width, in points. |
| `height` | number (0–1000) | Fixed height, in points. |
| `fillWidth` | boolean | Take all the width offered. |
| `fillHeight` | boolean | Take all the height offered. |
| `offsetX` | number (-1000–1000) | Horizontal shift in points (doesn't affect layout; e.g. inside a ZStack). |
| `offsetY` | number (-1000–1000) | Vertical shift in points (doesn't affect layout). |
| `opacity` | number (0–1) | Opacity of the whole element. |

### Slider

Status: **experimental** · since SDK 0.2 · children: none

A native-owned slider: the host moves it under the finger, calls `onChange` throttled while dragging and `onEnd` on release. Pass the new `value` back.

| Prop | Type | Meaning |
| --- | --- | --- |
| `value` | number (-1000000–1000000) | Current value. |
| `min` | number (-1000000–1000000) | Lower bound (default 0). |
| `max` | number (-1000000–1000000) | Upper bound (default 1). |
| `step` | number (0–1000000) | Step; 0 = continuous. |
| `onChange` | callback → `{ value: number }` | Called while dragging (throttled by the host). |
| `onEnd` | callback → `{ value: number }` | Called once on release with the final value. |
| `orientation` | `"horizontal"` \| `"vertical"` | Direction (default horizontal). |
| `color` | colour | Fill colour of the active track. |
| `trackStyle` | `"plain"` \| `"colorTemperature"` \| `"hue"` \| `"brightness"` \| `"gradient"` | Track drawing: plain, a light preset, or `gradient`. |
| `gradient` | data `colour[≤8]` (≤ 512 B) | Colours of the `gradient` track, start to end. |
| `thickness` | number (2–480) | Track thickness, in points (tall sliders as in bubble-card; up to a whole card's size, 0.2.1). |
| `thumb` | boolean | Draw the knob (default true). Without it the track is a fill bar the finger drags, like slider-button-card (0.2.2). |
| `disabled` | boolean | Greys the control out and ignores input. |
| `accessibilityLabel` | string (≤ 200) | VoiceOver label. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | colour or `"none"` | Background fill, drawn at `backgroundOpacity`. |
| `backgroundOpacity` | number (0–1) | Opacity of the background fill (default 0.15). |
| `cornerRadius` | number (0–24) | Corner radius of the background and border, in points. |
| `borderColor` | colour | Border colour (needs `borderWidth`). |
| `borderWidth` | number (0–8) | Border width, in points. |
| `width` | number (0–1000) | Fixed width, in points. |
| `height` | number (0–1000) | Fixed height, in points. |
| `fillWidth` | boolean | Take all the width offered. |
| `fillHeight` | boolean | Take all the height offered. |
| `offsetX` | number (-1000–1000) | Horizontal shift in points (doesn't affect layout; e.g. inside a ZStack). |
| `offsetY` | number (-1000–1000) | Vertical shift in points (doesn't affect layout). |
| `opacity` | number (0–1) | Opacity of the whole element. |

### Picker

Status: **experimental** · since SDK 0.2 · children: none

Choose one of `options`. The host shows the pick immediately and calls `onChange`; pass the new `value` back.

| Prop | Type | Meaning |
| --- | --- | --- |
| `value` | string (≤ 64) | The selected option's value. |
| `options` | data `({ value: string; label: string; icon?: string })[≤50]` (≤ 8192 B) | The options, at most 50. |
| `style` | `"menu"` \| `"segmented"` \| `"wheel"` | Presentation (default menu). |
| `onChange` | callback → `{ value: string }` | Called with the picked value. |
| `disabled` | boolean | Greys the control out and ignores input. |
| `accessibilityLabel` | string (≤ 200) | VoiceOver label. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | colour or `"none"` | Background fill, drawn at `backgroundOpacity`. |
| `backgroundOpacity` | number (0–1) | Opacity of the background fill (default 0.15). |
| `cornerRadius` | number (0–24) | Corner radius of the background and border, in points. |
| `borderColor` | colour | Border colour (needs `borderWidth`). |
| `borderWidth` | number (0–8) | Border width, in points. |
| `width` | number (0–1000) | Fixed width, in points. |
| `height` | number (0–1000) | Fixed height, in points. |
| `fillWidth` | boolean | Take all the width offered. |
| `fillHeight` | boolean | Take all the height offered. |
| `offsetX` | number (-1000–1000) | Horizontal shift in points (doesn't affect layout; e.g. inside a ZStack). |
| `offsetY` | number (-1000–1000) | Vertical shift in points (doesn't affect layout). |
| `opacity` | number (0–1) | Opacity of the whole element. |

### DatePicker

Status: **experimental** · since SDK 0.2 · children: none

Date/time input. Values are local wall-clock strings: `HH:MM`, `YYYY-MM-DD` or `YYYY-MM-DDTHH:MM`, by `mode`.

| Prop | Type | Meaning |
| --- | --- | --- |
| `mode` | `"time"` \| `"date"` \| `"datetime"` | What is picked (default datetime). |
| `value` | string (≤ 19, `^([0-9]{4}-[0-9]{2}-[0-9]{2})?(T?[0-9]{2}:[0-9]{2}(:[0-9]{2})?)?$`) | Current value. |
| `onChange` | callback → `{ value: string }` | Called with the new value (same format). |
| `style` | `"compact"` \| `"wheel"` \| `"graphical"` | Presentation (default compact). |
| `disabled` | boolean | Greys the control out and ignores input. |
| `accessibilityLabel` | string (≤ 200) | VoiceOver label. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | colour or `"none"` | Background fill, drawn at `backgroundOpacity`. |
| `backgroundOpacity` | number (0–1) | Opacity of the background fill (default 0.15). |
| `cornerRadius` | number (0–24) | Corner radius of the background and border, in points. |
| `borderColor` | colour | Border colour (needs `borderWidth`). |
| `borderWidth` | number (0–8) | Border width, in points. |
| `width` | number (0–1000) | Fixed width, in points. |
| `height` | number (0–1000) | Fixed height, in points. |
| `fillWidth` | boolean | Take all the width offered. |
| `fillHeight` | boolean | Take all the height offered. |
| `offsetX` | number (-1000–1000) | Horizontal shift in points (doesn't affect layout; e.g. inside a ZStack). |
| `offsetY` | number (-1000–1000) | Vertical shift in points (doesn't affect layout). |
| `opacity` | number (0–1) | Opacity of the whole element. |

### TextField

Status: **experimental** · since SDK 0.2 · children: none

Native text input. `pin` is a secure number pad (alarm codes): the text never shows.

| Prop | Type | Meaning |
| --- | --- | --- |
| `value` | string (≤ 1000) | Current text. |
| `placeholder` | string (≤ 200) | Shown while empty. |
| `keyboard` | `"text"` \| `"number"` \| `"pin"` | Keyboard (default text). |
| `maxLength` | number (1–1000) | Maximum characters. |
| `onChange` | callback → `{ value: string }` | Called as the text changes (throttled). |
| `onSubmit` | callback → `{ value: string }` | Called on return / done. |
| `disabled` | boolean | Greys the control out and ignores input. |
| `accessibilityLabel` | string (≤ 200) | VoiceOver label. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | colour or `"none"` | Background fill, drawn at `backgroundOpacity`. |
| `backgroundOpacity` | number (0–1) | Opacity of the background fill (default 0.15). |
| `cornerRadius` | number (0–24) | Corner radius of the background and border, in points. |
| `borderColor` | colour | Border colour (needs `borderWidth`). |
| `borderWidth` | number (0–8) | Border width, in points. |
| `width` | number (0–1000) | Fixed width, in points. |
| `height` | number (0–1000) | Fixed height, in points. |
| `fillWidth` | boolean | Take all the width offered. |
| `fillHeight` | boolean | Take all the height offered. |
| `offsetX` | number (-1000–1000) | Horizontal shift in points (doesn't affect layout; e.g. inside a ZStack). |
| `offsetY` | number (-1000–1000) | Vertical shift in points (doesn't affect layout). |
| `opacity` | number (0–1) | Opacity of the whole element. |

### Progress

Status: **experimental** · since SDK 0.2 · children: none

A linear bar or a ring showing `value` (0–1).

| Prop | Type | Meaning |
| --- | --- | --- |
| `value` | number (0–1) | Fraction done. |
| `kind` | `"linear"` \| `"circular"` | Shape (default linear). |
| `color` | colour | Fill colour. |
| `trackColor` | colour | Colour of the unfilled track. |
| `thickness` | number (1–32) | Bar / ring thickness, in points. |
| `segments` | data `({ from: number; to: number; color: colour })[≤16]` (≤ 1024 B) | Coloured ranges drawn on the track (gauge severities). |
| `accessibilityLabel` | string (≤ 200) | VoiceOver label. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | colour or `"none"` | Background fill, drawn at `backgroundOpacity`. |
| `backgroundOpacity` | number (0–1) | Opacity of the background fill (default 0.15). |
| `cornerRadius` | number (0–24) | Corner radius of the background and border, in points. |
| `borderColor` | colour | Border colour (needs `borderWidth`). |
| `borderWidth` | number (0–8) | Border width, in points. |
| `width` | number (0–1000) | Fixed width, in points. |
| `height` | number (0–1000) | Fixed height, in points. |
| `fillWidth` | boolean | Take all the width offered. |
| `fillHeight` | boolean | Take all the height offered. |
| `offsetX` | number (-1000–1000) | Horizontal shift in points (doesn't affect layout; e.g. inside a ZStack). |
| `offsetY` | number (-1000–1000) | Vertical shift in points (doesn't affect layout). |
| `opacity` | number (0–1) | Opacity of the whole element. |

### Path

Status: **experimental** · since SDK 0.2 · children: none

A vector shape from an SVG `d` subset (M/L/H/V/C/Q/A/Z), scaled from `viewBox` into its frame. `flowSpeed` animates the dash natively (energy flows) without JS ticks.

| Prop | Type | Meaning |
| --- | --- | --- |
| `d` | data `string` (≤ 8194 B) | Path data, at most 8 KB. |
| `viewBox` | string (≤ 64, `^-?[0-9.]+[ ,]+-?[0-9.]+[ ,]+[0-9.]+[ ,]+[0-9.]+$`) | `minX minY width height` (default `0 0 100 100`). |
| `fill` | colour or `"none"` | Fill colour (default none). |
| `stroke` | colour or `"none"` | Stroke colour (default none). |
| `strokeWidth` | number (0–64) | Stroke width, in viewBox units. |
| `lineCap` | `"butt"` \| `"round"` \| `"square"` | Stroke ends. |
| `lineJoin` | `"miter"` \| `"round"` \| `"bevel"` | Stroke corners. |
| `trimStart` | number (0–1) | Draw the stroke from this fraction of the length. |
| `trimEnd` | number (0–1) | Draw the stroke up to this fraction of the length. |
| `dash` | data `number[≤8]` (≤ 256 B) | Dash pattern (dash, gap, …) in viewBox units. |
| `flowSpeed` | number (-1000–1000) | Dash movement in viewBox units per second (negative = backwards). |
| `accessibilityLabel` | string (≤ 200) | VoiceOver label. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | colour or `"none"` | Background fill, drawn at `backgroundOpacity`. |
| `backgroundOpacity` | number (0–1) | Opacity of the background fill (default 0.15). |
| `cornerRadius` | number (0–24) | Corner radius of the background and border, in points. |
| `borderColor` | colour | Border colour (needs `borderWidth`). |
| `borderWidth` | number (0–8) | Border width, in points. |
| `width` | number (0–1000) | Fixed width, in points. |
| `height` | number (0–1000) | Fixed height, in points. |
| `fillWidth` | boolean | Take all the width offered. |
| `fillHeight` | boolean | Take all the height offered. |
| `offsetX` | number (-1000–1000) | Horizontal shift in points (doesn't affect layout; e.g. inside a ZStack). |
| `offsetY` | number (-1000–1000) | Vertical shift in points (doesn't affect layout). |
| `opacity` | number (0–1) | Opacity of the whole element. |

### Chart

Status: **experimental** · since SDK 0.2 · children: none

A native chart (Swift Charts). At most 8 series and 2000 points in total.

| Prop | Type | Meaning |
| --- | --- | --- |
| `kind` | `"line"` \| `"area"` \| `"bar"` \| `"step"` \| `"scatter"` \| `"heatStrip"` | Mark type for series without their own `kind` (default line). |
| `series` | data `({ name?: string; color?: colour; kind?: "line" \| "area" \| "bar" \| "step" \| "scatter" \| "heatStrip"; x?: number[≤2000]; y: (number \| null)[≤2000] })[≤8]` (≤ 98304 B, ≤ 2000 `y` values in total) | The data: `y` values (null = gap) and optional `x` (same length; numbers, epoch ms with `xKind: "time"`). |
| `xKind` | `"index"` \| `"time"` | How `x` is read (default index; `time` = epoch ms). |
| `yMin` | number (-1000000000–1000000000) | Lower end of the y axis (default: from data). |
| `yMax` | number (-1000000000–1000000000) | Upper end of the y axis (default: from data). |
| `thresholds` | data `({ value: number; color?: colour; label?: string })[≤8]` (≤ 1024 B) | Horizontal rules (or colour bands for `heatStrip`). |
| `axes` | `"none"` \| `"x"` \| `"y"` \| `"both"` | Which axes are drawn (default both). |
| `smooth` | boolean | Curved lines (Catmull-Rom). |
| `lineWidth` | number (0.5–8) | Line width, in points. |
| `onSelect` | callback → `{ series: number; index: number }` | Called when the user scrubs or taps a point. |
| `accessibilityLabel` | string (≤ 200) | VoiceOver label. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | colour or `"none"` | Background fill, drawn at `backgroundOpacity`. |
| `backgroundOpacity` | number (0–1) | Opacity of the background fill (default 0.15). |
| `cornerRadius` | number (0–24) | Corner radius of the background and border, in points. |
| `borderColor` | colour | Border colour (needs `borderWidth`). |
| `borderWidth` | number (0–8) | Border width, in points. |
| `width` | number (0–1000) | Fixed width, in points. |
| `height` | number (0–1000) | Fixed height, in points. |
| `fillWidth` | boolean | Take all the width offered. |
| `fillHeight` | boolean | Take all the height offered. |
| `offsetX` | number (-1000–1000) | Horizontal shift in points (doesn't affect layout; e.g. inside a ZStack). |
| `offsetY` | number (-1000–1000) | Vertical shift in points (doesn't affect layout). |
| `opacity` | number (0–1) | Opacity of the whole element. |

### Image

Status: **experimental** · since SDK 0.2 · children: none

An image the host loads (plugins never fetch): a readable entity's picture (`entity_picture`, media artwork; a camera snapshot needs the camera to be granted), or a `/local/…` file. Size-capped by the host.

| Prop | Type | Meaning |
| --- | --- | --- |
| `entity` | string (≤ 255) | Entity whose picture is shown (must be readable). |
| `path` | string (≤ 256, `^/local/(?!.*\.\.)[A-Za-z0-9._~/-]+$`) | A file under HA's `/local/` (no `..`, no escapes). |
| `contentMode` | `"fit"` \| `"fill"` | Scaling into the frame (default fit). |
| `refreshSeconds` | number (0–3600) | Reload interval for camera snapshots (0 = never; host minimum 5). |
| `live` | boolean | Plays a granted camera `entity`'s live stream (HLS, else MJPEG; muted) instead of snapshots (0.2.2). |
| `frigateEvent` | string (≤ 160, `^[A-Za-z0-9_-]{1,64}/[A-Za-z0-9._-]{1,80}$`) | A Frigate event `<instance_id>/<event_id>` the `frigate` profile returned to this card; shows `frigateMedia` instead of `entity`/`path` (0.2.2). |
| `frigateMedia` | `"thumbnail"` \| `"snapshot"` \| `"clip"` | What of `frigateEvent` is shown: thumbnail (default), snapshot, or the clip played with controls (0.2.2). |
| `accessibilityLabel` | string (≤ 200) | VoiceOver label. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | colour or `"none"` | Background fill, drawn at `backgroundOpacity`. |
| `backgroundOpacity` | number (0–1) | Opacity of the background fill (default 0.15). |
| `cornerRadius` | number (0–24) | Corner radius of the background and border, in points. |
| `borderColor` | colour | Border colour (needs `borderWidth`). |
| `borderWidth` | number (0–8) | Border width, in points. |
| `width` | number (0–1000) | Fixed width, in points. |
| `height` | number (0–1000) | Fixed height, in points. |
| `fillWidth` | boolean | Take all the width offered. |
| `fillHeight` | boolean | Take all the height offered. |
| `offsetX` | number (-1000–1000) | Horizontal shift in points (doesn't affect layout; e.g. inside a ZStack). |
| `offsetY` | number (-1000–1000) | Vertical shift in points (doesn't affect layout). |
| `opacity` | number (0–1) | Opacity of the whole element. |

### RadarMap

Status: **experimental** · since SDK 0.2.2 · children: none

A weather radar map the host draws (Apple Maps with RainViewer's past radar frames, animated). Needs manifest `permissions.weatherRadar`; without it the host shows a placeholder. The centre defaults to the Home Assistant home location, which the plugin never learns.

| Prop | Type | Meaning |
| --- | --- | --- |
| `latitude` | number (-90–90) | Map centre latitude (default: HA home; needs `longitude` too). |
| `longitude` | number (-180–180) | Map centre longitude (default: HA home). |
| `zoom` | number (1–12) | Zoom level, web-map style (default 7; radar tiles stop at 7, the map keeps zooming). |
| `mapStyle` | `"auto"` \| `"light"` \| `"dark"` \| `"satellite"` \| `"hybrid"` | Base map (default auto: follows light/dark mode). |
| `colorScheme` | `"original"` \| `"universalBlue"` \| `"titan"` \| `"twc"` \| `"meteored"` \| `"nexrad"` \| `"rainbow"` \| `"darkSky"` | RainViewer colour scheme (default universalBlue). Since 2025 RainViewer serves Universal Blue for every scheme; the others are kept for old configs. |
| `smooth` | boolean | Smoothed radar (default true). |
| `snow` | boolean | Show snow in its own colours. |
| `frames` | number (1–13) | Past frames animated, newest last (default 5; 10 minutes apart). |
| `frameMs` | number (100–5000) | Delay between frames (default 500 ms). |
| `restartMs` | number (0–10000) | Pause on the newest frame before restarting (default 1000 ms). |
| `startPaused` | boolean | Start paused on the newest frame (still refreshed as new radar arrives). |
| `radarOpacity` | number (0–1) | Radar layer opacity (default 1). |
| `interactive` | boolean | Pan and pinch-zoom (default true; false = static map). |
| `scroll` | boolean | Pan by dragging (default true; false keeps pinch-zoom so the page scrolls past the map). |
| `homeMarker` | boolean | A marker on the HA home location. |
| `markers` | data `({ latitude: number; longitude: number; icon?: string; color?: colour; label?: string })[≤16]` (≤ 2048 B) | Extra markers (e.g. a granted person's position). |
| `showPlayback` | boolean | Play/pause and step buttons. |
| `showProgress` | boolean | A frame timeline under the map (tap a segment to show that frame). |
| `showZoom` | boolean | Zoom in/out buttons. |
| `showTimestamp` | boolean | The shown frame's time (default true). |
| `showRecenter` | boolean | A button back to the configured centre and zoom. |
| `showScale` | boolean | A distance scale. |
| `showRange` | boolean | Range rings around the first marker, else the centre (50/100/150/200 km, or miles with `rangeUnit`). |
| `rangeUnit` | `"km"` \| `"mi"` | Unit of the range rings (default km). |
| `accessibilityLabel` | string (≤ 200) | VoiceOver label. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | colour or `"none"` | Background fill, drawn at `backgroundOpacity`. |
| `backgroundOpacity` | number (0–1) | Opacity of the background fill (default 0.15). |
| `cornerRadius` | number (0–24) | Corner radius of the background and border, in points. |
| `borderColor` | colour | Border colour (needs `borderWidth`). |
| `borderWidth` | number (0–8) | Border width, in points. |
| `width` | number (0–1000) | Fixed width, in points. |
| `height` | number (0–1000) | Fixed height, in points. |
| `fillWidth` | boolean | Take all the width offered. |
| `fillHeight` | boolean | Take all the height offered. |
| `offsetX` | number (-1000–1000) | Horizontal shift in points (doesn't affect layout; e.g. inside a ZStack). |
| `offsetY` | number (-1000–1000) | Vertical shift in points (doesn't affect layout). |
| `opacity` | number (0–1) | Opacity of the whole element. |

### Modal

Status: **experimental** · since SDK 0.2 · children: nodes

A host sheet with its children as content while `presented`. The host only opens it right after a user tap in the card; closing (swipe or close button) calls `onDismiss`: set `presented` back to false.

| Prop | Type | Meaning |
| --- | --- | --- |
| `presented` | boolean | Whether the sheet is open. |
| `title` | string (≤ 100) | Sheet title. |
| `onDismiss` | callback → `{}` | Called when the user closes the sheet. |

### ChildCard

Status: **experimental** · since SDK 0.2 · children: none

A card from the plugin's **own** config (e.g. `cards[2]`), rendered natively by the host with that card's own permissions. Plugins pick a config subtree; they can't build new cards. With `as: "row"` (0.2.1) the subtree is an entities-card row instead: an entity id, `{entity, …}` or a row `{type, …}`.

| Prop | Type | Meaning |
| --- | --- | --- |
| `configPath` | string (≤ 256, `^([A-Za-z_][A-Za-z0-9_]{0,63}|\["[^"\\]{1,64}"\])(\.[A-Za-z_][A-Za-z0-9_]{0,63}|\[[0-9]{1,3}\]|\["[^"\\]{1,64}"\])*$`) | Path into the card config, e.g. `cards[2]`, `card` or `states["Not home"]`. |
| `as` | `"card"` \| `"row"` | What the subtree is: a card (default) or an entities-card row (0.2.2). |
| `overrides` | data `({ path: string; json: string })[≤128]` (≤ 32768 B) | Values (JSON) replacing **templated** strings of the subtree (0.2.3), for config-template-card: `path` is relative to `configPath` and must lead to a string containing `${`. The host drops an override that leads elsewhere, passes through an action key (`tap_action`, `action`, `perform_action`, `service`, `data`, `target`, …), holds such a key, or names an entity id the card can't read. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | colour or `"none"` | Background fill, drawn at `backgroundOpacity`. |
| `backgroundOpacity` | number (0–1) | Opacity of the background fill (default 0.15). |
| `cornerRadius` | number (0–24) | Corner radius of the background and border, in points. |
| `borderColor` | colour | Border colour (needs `borderWidth`). |
| `borderWidth` | number (0–8) | Border width, in points. |
| `width` | number (0–1000) | Fixed width, in points. |
| `height` | number (0–1000) | Fixed height, in points. |
| `fillWidth` | boolean | Take all the width offered. |
| `fillHeight` | boolean | Take all the height offered. |
| `offsetX` | number (-1000–1000) | Horizontal shift in points (doesn't affect layout; e.g. inside a ZStack). |
| `offsetY` | number (-1000–1000) | Vertical shift in points (doesn't affect layout). |
| `opacity` | number (0–1) | Opacity of the whole element. |

Colour tokens: `primary`, `secondary`, `accent`, `on`, `off`, `success`, `warning`, `error`. A colour prop also takes `#rrggbb` or `#rrggbbaa`.

<!-- /generated -->
