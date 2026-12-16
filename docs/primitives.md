# Primitives

> **Status:** see each primitive · Available since: SDK 0.1, protocol 1

Plugins render only these components. Import them from `@homatic/sdk`. The app validates every prop against
[`primitives.schema.json`](../dist/primitives.schema.json), which is generated from
`packages/sdk/src/primitives.spec.ts`: wrong types, values out of range, unknown props or unknown primitives
fail the card with an error state (in tests: an exception).

- Text goes **only** inside `Text` (and `Button` labels) as strings or numbers. It is never parsed as markdown
  or HTML and is cut at 1000 characters.
- Callbacks (`onPress`, `onChange`) are functions; the renderer replaces them with callback ids. Changing a
  callback between renders is cheap.
- Use `key` for lists, as in React.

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
| `background` | `"none"` \| `"primary"` \| `"secondary"` \| `"accent"` \| `"on"` \| `"off"` \| `"success"` \| `"warning"` \| `"error"` | Background fill (a theme colour token, drawn at low opacity). |
| `cornerRadius` | number (0–24) | Corner radius of the background, in points. |
| `opacity` | number (0–1) | Opacity of the whole element. |

### HStack

Status: **stable** · since SDK 0.1 · children: nodes

Lays children out horizontally.

| Prop | Type | Meaning |
| --- | --- | --- |
| `spacing` | number (0–64) | Gap between children, in points. |
| `align` | `"top"` \| `"center"` \| `"bottom"` | Vertical alignment of children. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | `"none"` \| `"primary"` \| `"secondary"` \| `"accent"` \| `"on"` \| `"off"` \| `"success"` \| `"warning"` \| `"error"` | Background fill (a theme colour token, drawn at low opacity). |
| `cornerRadius` | number (0–24) | Corner radius of the background, in points. |
| `opacity` | number (0–1) | Opacity of the whole element. |

### Text

Status: **stable** · since SDK 0.1 · children: text

Plain text. Children are strings; never rendered as markdown.

| Prop | Type | Meaning |
| --- | --- | --- |
| `style` | `"title"` \| `"headline"` \| `"body"` \| `"subheadline"` \| `"caption"` | Type style (Dynamic Type). |
| `weight` | `"regular"` \| `"medium"` \| `"semibold"` \| `"bold"` | Font weight. |
| `color` | `"primary"` \| `"secondary"` \| `"accent"` \| `"on"` \| `"off"` \| `"success"` \| `"warning"` \| `"error"` | Text colour token. |
| `lineLimit` | number (1–10) | Maximum number of lines. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | `"none"` \| `"primary"` \| `"secondary"` \| `"accent"` \| `"on"` \| `"off"` \| `"success"` \| `"warning"` \| `"error"` | Background fill (a theme colour token, drawn at low opacity). |
| `cornerRadius` | number (0–24) | Corner radius of the background, in points. |
| `opacity` | number (0–1) | Opacity of the whole element. |

### Icon

Status: **stable** · since SDK 0.1 · children: none

A Material Design Icon (`mdi:*`) drawn with the app's SF Symbol mapping.

| Prop | Type | Meaning |
| --- | --- | --- |
| `name` | string (≤ 64) | Icon name, e.g. `mdi:lightbulb`. |
| `size` | number (8–64) | Point size. |
| `color` | `"primary"` \| `"secondary"` \| `"accent"` \| `"on"` \| `"off"` \| `"success"` \| `"warning"` \| `"error"` | Icon colour token. |
| `padding` | number (0–32) | Inner padding on all sides, in points. |
| `background` | `"none"` \| `"primary"` \| `"secondary"` \| `"accent"` \| `"on"` \| `"off"` \| `"success"` \| `"warning"` \| `"error"` | Background fill (a theme colour token, drawn at low opacity). |
| `cornerRadius` | number (0–24) | Corner radius of the background, in points. |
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
| `background` | `"none"` \| `"primary"` \| `"secondary"` \| `"accent"` \| `"on"` \| `"off"` \| `"success"` \| `"warning"` \| `"error"` | Background fill (a theme colour token, drawn at low opacity). |
| `cornerRadius` | number (0–24) | Corner radius of the background, in points. |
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
| `background` | `"none"` \| `"primary"` \| `"secondary"` \| `"accent"` \| `"on"` \| `"off"` \| `"success"` \| `"warning"` \| `"error"` | Background fill (a theme colour token, drawn at low opacity). |
| `cornerRadius` | number (0–24) | Corner radius of the background, in points. |
| `opacity` | number (0–1) | Opacity of the whole element. |

### Spacer

Status: **stable** · since SDK 0.1 · children: none

Flexible space inside a stack.

| Prop | Type | Meaning |
| --- | --- | --- |
| `minLength` | number (0–200) | Minimum length, in points. |

### Planned primitives

Not available yet. Rendering one fails the card with `EINVALID`.

| Primitive | Purpose |
| --- | --- |
| `ZStack` | Overlapping layout with absolute positioning. |
| `Path` | Vector shapes from an SVG `d` subset (D-pads, gauges). |
| `Slider` | Native-owned drag with throttled `onChange` and `onEnd`. |
| `Image` | Host-loaded images from HA (size-capped). |
| `Modal` | Full-screen host sheet (e.g. editors). |
| `ScrollView` | Scrolling list content. |
| `TextField` | Text input. |
| `Picker` | Option menus. |

Colour tokens: `primary`, `secondary`, `accent`, `on`, `off`, `success`, `warning`, `error`.

<!-- /generated -->
