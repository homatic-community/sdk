# Styling and theme

> **Status:** experimental · Available since: SDK 0.1

Plugins don't write CSS. Primitives take a small set of style props, and the app draws them with the same
look as its native cards. The card's outer frame (background, corner radius, padding) belongs to the app, so
your root element starts inside the card.

## Layout

- `VStack` / `HStack` with `spacing` (0–64 pt) and `align`.
- `Spacer` pushes siblings apart.
- `padding` (0–32 pt) on stacks and text.

There is no absolute positioning, no fixed widths, and no overlap yet (`ZStack` is **planned**). Cards adapt to
the column width the dashboard gives them; design for 160–430 pt wide.

## Colour tokens

Colours are **tokens**, not hex values, so cards follow light/dark mode and the user's accent automatically:

| Token | Use |
| --- | --- |
| `primary` | Main text |
| `secondary` | Supporting text, inactive icons |
| `accent` | The app's accent colour |
| `on` / `off` | Entity active / inactive state (as native cards draw lights, switches) |
| `success` / `warning` / `error` | Status |

`background` takes a token (drawn at low opacity, like native chips) or `none`; `cornerRadius` (0–24 pt) rounds
it. `opacity` dims an element.

## Typography

`Text` `style`: `title`, `headline`, `body` (default), `subheadline`, `caption`. These are Dynamic Type styles:
they scale with the user's text size setting, so never assume text fits on one line; use `lineLimit`.
`weight`: `regular`, `medium`, `semibold`, `bold`.

## Icons

`Icon name="mdi:…"` takes Material Design Icon names, like Lovelace. The app maps them to SF Symbols; unknown
names fall back to a generic symbol. Use `color` tokens on icons too.

## Light and dark

Tokens adapt by themselves. If you must branch, use `useTheme().colorScheme`.
