# Concepts

> **Status:** experimental · Available since: SDK 0.1, protocol 1

## What a plugin is

A plugin renders one or more **Lovelace card types** (for example `custom:homatic-hello-card`) in the Homatic
app. When a dashboard contains a card type the app doesn't render natively, and a signed plugin for it exists,
the app offers to install it. From then on that card is drawn by your plugin.

A plugin is:

- `manifest.json`: identity, the card types, and the **permissions** it needs ([manifest.md](manifest.md)).
- `src/index.tsx`: a React component, the card (exported as `default`).
- optional `assets/`: small files shipped with it (no executable code).

The plugins repository builds it into `plugin.bundle.js`, packs `{manifest.json, plugin.bundle.js, assets/}`
into a `.tgz`, signs it and publishes it ([publishing.md](publishing.md)).

## How it runs

```
 dashboard YAML ──► app ──► your component (JavaScriptCore, sandboxed)
                    ▲                │  React renders primitives
                    │                ▼
   SwiftUI views ◄── validated ops ◄─ @homatic/renderer
                    │
   HA state, ◄──────┘ only what the permissions allow
   service calls
```

- **JavaScriptCore, not a browser.** There is no DOM, `window`, `document`, `fetch`, `XMLHttpRequest`,
  `localStorage`, `WebSocket`, `eval`-based tooling, or Node APIs. Libraries that need them won't work.
  Plain JS libraries (date math, formatting, parsing) are fine, but they count toward the bundle limit.
- **React comes from the app.** `react` and `@homatic/sdk` are provided by the app's runtime
  (`homatic-runtime.js`) and are never bundled into your plugin. Import them normally.
- **Native rendering.** Your component returns **primitives** (`VStack`, `Text`, `Toggle`, …), never HTML.
  The renderer turns the tree into a list of operations; the app validates every operation against the
  primitive schema and draws real SwiftUI views. An invalid operation shows the card's error state.
- **One context per plugin, one root per card.** All cards of your plugin on screen share one JS context;
  each card is a separate React root with its own config and permissions. Cards of the same plugin can see
  each other's data (same plugin, same consent).
- **Shared JS thread.** All plugins share one background thread. A single JS task running longer than
  250 ms disables your plugin for the session (the **watchdog**). Never busy-loop or compute heavy things
  synchronously.
- **Off-screen cards are paused.** They receive the latest state when they come back.
- **Cached first paint.** The app keeps the last rendered tree of each card and shows it instantly while
  your plugin starts, then swaps in the live tree. Render deterministically from state so the swap is
  invisible.

## What a plugin can do

| Can | How |
| --- | --- |
| Read entities named in its card config | `useEntity`, `permissions.entities` |
| Call allowed services on those entities | `useService`, `permissions.services` |
| Keep small data (per HA server) | `useStorage`, `permissions.storage` |
| Talk to a supported integration (WS, events, REST) | `useRequest`, `useSubscription`, `useApi`, `permissions.integrations` |
| Follow light/dark mode | `useTheme` |

## What a plugin can't do

- See tokens, URLs, other entities, the user's location, or the dashboard around it.
- Make network requests. Domain access is **planned** ([permissions.md](permissions.md#network-planned)).
- Call `homeassistant.*`, `hassio.*`, `shell_command.*`, `rest_command.*`, `pyscript.*`, `recorder.*` or
  `system_log.*` services, ever.
- Target areas, devices, labels or floors; only explicit entity ids.
- Draw outside its card, open URLs, present sheets or alerts, or navigate.
- Run in widgets, notifications or the background.

## Interaction model

Taps and toggles are handled natively. The app shows press feedback and the toggle's new position
immediately, then calls your `onPress` / `onChange`. Your callbacks run asynchronously. Never assume a
callback runs within the same frame. Gestures beyond tap (long press, hold-to-repeat, drag) and animations are
**planned**.
