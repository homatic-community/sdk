# Testing

> **Status:** experimental · Available since: SDK 0.1

`@homatic/testing` renders your card with the same renderer the app uses, against a mock Home Assistant, and
gives you the resulting node tree. Tests run in Node with vitest; no app or simulator needed.

```tsx
import { describe, expect, it } from "vitest";
import { render } from "@homatic/testing";
import Card from "../src/index.tsx";
import manifest from "../manifest.json" with { type: "json" };

describe("my card", () => {
  it("toggles the light", async () => {
    const r = await render(Card, {
      manifest,
      config: { type: "custom:my-card", entity: "light.desk" },
      entities: { "light.desk": { state: "off", attributes: { friendly_name: "Desk lamp" } } },
    });
    expect(r.text()).toContain("Desk lamp");
    await r.toggle(r.find("Toggle"), true);
    expect(r.calls).toEqual([{ domain: "light", service: "toggle", data: { entity_id: "light.desk" }, target: undefined }]);
    await r.setEntity("light.desk", "on");
    expect(r.find("Toggle").props.value).toBe(true);
  });
});
```

## `render(Component, options)`

| Option | Meaning |
| --- | --- |
| `config` | The card's Lovelace config |
| `entities` | `entity_id → state string or partial entity` |
| `manifest` | Your manifest; `services`, `storage` and `integrations` are enforced like the app does |
| `storage` | Initial `useStorage` data |
| `theme` | `{ colorScheme: "light" \| "dark" }` |
| `integrations` | `profile → { ws?(message), rest?(method, path, body), readable? }` fake integrations; `readable` lists fixture entities the profile makes readable |
| `serviceError` | Make every service call fail with `EFAILED` or `EDENIED` |
| `locale` | `{ language, uses24h }` for `useLocale` |
| `history` | `useHistory` data: `entity_id → points`, or a generator such as `mock.history.auto` |
| `statistics` | `useStatistics` data: `statistic_id → rows`, or a generator such as `mock.statistics` |
| `logbook` | `useLogbook` data: `entity_id → entries`, or a generator such as `mock.logbook` |
| `forecasts` | `useForecast` data: `entity_id → { daily?, hourly?, twice_daily? }`, or a generator such as `mock.forecast` |
| `calendars` | `useCalendarEvents` data: `calendar entity_id → events`, or a generator such as `mock.calendar.events` |
| `areas`, `floors` | `useAreas` data; area entities are filtered to the readable ones and empty areas dropped, like the app |
| `now` | The host clock for `useNow` and relative windows (epoch ms or `Date`); default `mock.NOW`, `"live"` for the real clock |
| `childCards` | `configPath → text` the app would show for a `ChildCard` at that path |
| `onCommit` | Called after every accepted commit, and with the error when one is rejected |

A data fixture is either a record or a function `(id, query, entity) => rows | undefined`. A record is cut to
the requested window (history also gets the state at the window's start); a function gets the window and returns
exactly what it wants. Results are downsampled to `maxPoints` and capped by the [limits](limits.md) like the app.

## Result

| Member | Use |
| --- | --- |
| `find(type, predicate?)`, `findAll(type)` | Nodes by primitive type |
| `getByText(text)` | The node whose text is `text` (else the first containing it) |
| `text(node?)`, `toString()` | Text content; a readable tree dump |
| `press(node)`, `toggle(node, value)` | Tap a `Button`/`Pressable`; flip a `Toggle` |
| `slide(node, value, { end? })` | Drag a `Slider`: `onChange`, then `onEnd` (skip with `end: false`) |
| `pick(node, value)` | Choose in a `Picker` or `DatePicker` |
| `type(node, text, { submit? })` | Type into a `TextField` (`onChange` with the whole text), optionally `onSubmit` |
| `longPress(node)`, `doubleTap(node)`, `tapAt(node, x, y)` | `Pressable` gestures; `x`/`y` are 0–1 of its size |
| `swipe(node, direction)` | A `Swipe` gesture: `"left" \| "right" \| "up" \| "down"` |
| `page(node, index)` | A `Pager` drag settling on page `index` (`onIndexChange`) |
| `select(node, { series, index })` | Scrub/tap a `Chart` point |
| `dismiss(node)` | Close a `Modal` like a swipe-down (`onDismiss`) |
| `advance(ms)` | Move the host clock (`useNow`, relative windows) |
| `childCard(node)` | `{ path, card, text }`: the config subtree a `ChildCard` shows and the `childCards` text for it |
| `setEntity(id, e)`, `emit(profile, eventType, data)` | Push state and events |
| `settle()` | Let pending promises and effects run |
| `calls`, `requests` | Service calls and all bridge requests made |
| `actions` | Every `useAction` run the app accepted, as `{ action, entity? }` (`toggle` and `perform-action` also land in `calls`) |
| `storage`, `subscriptions()`, `callbackCount()`, `unmount()` | Inspect lifecycle and leaks |

Every op is checked against the primitive schema (unknown primitives and props, values out of range, text
outside `Text`/`Button`, too many nodes), so a test fails with a `SchemaError` where the app would show the error
state. A `Modal` that becomes `presented` outside the handling of a user interaction (an interaction helper above)
fails the same way, because the app refuses to open it.

## Mock data

`mock` (from `@homatic/testing`) builds entities and hook data that look like Home Assistant's, without any real
home's data. Everything is deterministic: values come from `mock.seed(entity_id)` and grid-aligned times, and the
default clock is the fixed `mock.NOW`, so the same window always gives the same points. The app's demo mode uses the
same generators, so a story looks the same on the web and on the phone.

```tsx
import { defineStories, mock } from "@homatic/testing";

export default defineStories([
  {
    name: "Living room",
    config: { type: "custom:my-card", entity: "sensor.living_temp", light: "light.ceiling" },
    entities: mock.entities(
      mock.sensor("sensor.living_temp", 21.5, { unit: "°C", device_class: "temperature" }),
      mock.light("light.ceiling", { brightness: 180 }),
    ),
    history: mock.history.auto,
  },
]);
```

| Helper | Gives |
| --- | --- |
| `mock.light`, `climate`, `cover`, `vacuum`, `mediaPlayer`, `weather` | Entities with realistic attributes and `supported_features` (`mock.FEATURES`); options for the usual attributes, `unavailable`, extra `attributes` |
| `mock.sensor(id, value, { unit, device_class })`, `battery`, `binarySensor`, `switch` | Simple entities |
| `mock.entities(...list)` | An `entities` fixture from builder results |
| `mock.history.auto` | Picks by domain and value: thermostat/humidifier curves, a numeric wave, otherwise on/off flips |
| `mock.history.wave`, `mock.history.wave.around(base)`, `mock.history.flips` | A daily wave around the value; state flips ending in the current state |
| `mock.statistics` | Hourly/daily/… buckets: energy sensors (`mock.energy.*`) sum their rates, counters grow, measurements wave |
| `mock.logbook` | The generated history's changes, alternating user and automation causes |
| `mock.forecast`, `mock.forecast.daily(id)`, `mock.forecast.hourly(id)` | 7 days, 24 hours or 14 half-days around the entity's temperature |
| `mock.calendar.events` | Events relative to today: this evening, tomorrow morning, an all-day one, later in the week |
| `mock.NOW`, `mock.seed`, `mock.wave`, `mock.energyRate` | The building blocks, for your own generators |

Real data from your own Home Assistant doesn't belong in a public plugin repo. If you need it, anonymise it first
(renamed ids, no names or places, shifted times).

## Stories

`stories.tsx` holds named scenarios of your card: render options plus an optional `play` that interacts to reach a
state. The [storybook](storybook.md) shows them; `renderStory(Card, story, { manifest })` renders one in a test, so
CI can check that every story still renders.

## What the mock enforces

With a `manifest`, the mock applies the app's rules, so a test fails with `EDENIED`/`EINVALID`/`ELIMIT` where the
app would:

- **Services and storage:** only `permissions.services`; the storage quota.
- **Readable entities:** with `permissions.entities`, only fixture entities named in the config at its `configKeys`
  (or the default keys), in `extra`, or matched by `entities.domains` are readable, plus those an integration
  profile makes readable (`scheduler`: `switch.schedule_*`; other profiles: the mock's `readable`); the others are
  simply missing, like in the app. Every hook that takes entity ids (history, statistics, logbook, forecast, calendar, `useAction`) refuses an
  unreadable one. `useAreas` and `useEntities` only see readable entities.
- **Sensitive domains** (including `calendar`, and garage/gate/door covers) need `entities.sensitiveDomains`;
  `entities.domains` never grants one.
- **`permissions.history`** for `useHistory`, `useStatistics` and `useLogbook`; window and count limits.
- **`useAction`:** `toggle` needs `<domain>.toggle` or `homeassistant.toggle` in `services`; `perform-action`/
  `call-service` follow the service rules and every target must be readable; `more-info` needs a readable entity;
  `navigate` only takes app paths (`/…` or `#…`); `url` is always `EDENIED`.
- **Integrations:** only profiles listed in `permissions.integrations`.

It does **not** check target rules beyond readability, or the integration profiles' own field rules;
`homatic validate` and the app do. Test with the same config keys your manifest declares, and look at the app on
the staging channel before asking for prod.

## Tips

- Test every config option your README documents, plus missing/invalid config.
- Test `unavailable` entities and rejected service calls (`mock.*` builders take `unavailable: true`).
- After `unmount()`, `subscriptions()` and `callbackCount()` should be 0.
