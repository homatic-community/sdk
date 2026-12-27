# Hooks

> **Status:** experimental · Available since: SDK 0.1

All hooks come from `@homatic/sdk` and work only inside a card component. Requests reject with a
`HomaticError` whose `code` is one of:

| Code | Meaning |
| --- | --- |
| `EDENIED` | Not allowed by the manifest or this card's config ([permissions.md](permissions.md)) |
| `EFAILED` | Home Assistant rejected it, or it failed in transit |
| `EINVALID` | Malformed request (wrong types, too large) |
| `ELIMIT` | A rate, count or size limit ([limits.md](limits.md)) |
| `EUNAVAILABLE` | Not connected, or the plugin is shutting down |

Error messages never contain server details. Branch on `code`.

## useConfig

```ts
function useConfig<T>(): T
```

The card's Lovelace config as written in the dashboard YAML (including `type`). Re-renders when the user edits
the card. Validate it yourself and render a helpful message for missing keys; the user sees your text.

## useEntity

```ts
function useEntity(entityId: string | undefined | null): HassEntity
// HassEntity: { entity_id, state, attributes, last_changed, last_updated }
```

Live state of one entity, same shape as in the HA frontend. Entities the card can't read, unknown ids and
`undefined` all return `{ state: "unavailable", attributes: {} }`. Re-renders only when that entity changes.

## useService

```ts
const call = useService();
await call(domain, service, data?, target?);   // target: { entity_id: string | string[] }
```

Resolves when HA accepted the call. The service must be in `permissions.services` (or come from the config via
`servicesFromConfig`) and every target must be readable by the card. The app shows its usual spinner and error
toast; catch the rejection if you don't want an unhandled promise.

```ts
call("light", "turn_on", { brightness_pct: 40 }, { entity_id: "light.desk" }).catch(() => {});
```

## useServiceResponse

```ts
const call = useServiceResponse();
const res = await call("todo", "get_items", {}, { entity_id: "todo.shopping" });
// res: { "todo.shopping": { items: [...] } }
```

For services that answer with data (SDK 0.2.1): `todo.get_items`, `weather.get_forecasts`, `calendar.get_events`,
a media player's queue or search. Same rules as `useService` (the service granted, every target readable), so the
answer is only ever about entities the card may read. `EINVALID` when the service has no response; `ELIMIT` when
the answer is over 256 KB (`maxBatchBytes`). In
`@homatic/testing`: the `serviceResponses` option.

## useStorage

```ts
const [value, setValue] = useStorage<T>(key, initial);
await setValue(next);        // null deletes
```

Small JSON data shared by all cards of the plugin, kept per Home Assistant server, capped by
`permissions.storage` (bytes). The update is optimistic; on `ELIMIT` it rolls back and rejects.

## useTheme

```ts
const { colorScheme } = useTheme();   // "light" | "dark"
```

Usually unnecessary: colour tokens adapt automatically ([styling-and-theme.md](styling-and-theme.md)).

## useLocale

```ts
const { language, uses24h } = useLocale();   // e.g. { language: "hu", uses24h: true }
```

The app's language (BCP 47 code, follows the app's language setting) and clock format, for strings and times the
plugin formats itself. Since SDK 0.1.2; use `"sdk": "^0.1.2"` in the manifest when you rely on it.

## useRequest

```ts
const { data, error, loading, refresh } = useRequest<T>(profile, message | null);
```

Sends a WebSocket message through an [integration profile](permissions.md#integrations) and keeps the result.
Re-sent when `message` changes (compared as JSON), on `refresh()`, and after every reconnect. `null` sends
nothing. The response is filtered by the profile, so data about entities the card can't read is removed.

## useSubscription

```ts
useSubscription(profile, eventType, (data) => { /* … */ });
```

Subscribes to a Home Assistant event allowed by the profile. Released when the card goes away; re-established
by the app after a reconnect. Event data is filtered like responses. The handler may change between renders.
At most 8 subscriptions per card.

## useApi

```ts
const api = useApi(profile);
const result = await api.post<T>(path, body);   // POST /api/<path> on the connected HA
```

REST calls allowed by the profile: exact path, validated body, no redirects, response filtered. The plugin
never sees the URL or token.

## Data hooks (SDK 0.2)

Times on the wire are epoch milliseconds, except forecast `datetime` and calendar `start`/`end`, which keep
Home Assistant's strings. Windows are `{ hours }` (rolling, ends at the app's "now") or `{ start, end? }`
(numbers, ISO strings or `Date`s; `end` defaults to now). Every entity must be readable for the card
([permissions.md](permissions.md#entities)); one that isn't rejects the whole request with `EDENIED`.
Up to 16 entities per request ([limits.md](limits.md)). Like `useRequest`, they re-fetch after a reconnect and
on `refresh()`.
In tests and stories, the `history`, `statistics`, `logbook`, `forecasts` and `calendars` render options feed
them, often from the `mock` generators ([testing.md](testing.md#mock-data)).

## useHistory

```ts
const { data, error, loading, refresh } = useHistory(ids, { hours: 24, attribute?, maxPoints: 200 });
// data: { [entity_id]: { t, s, v?, a? }[] }
```

Recorded states (needs [`permissions.history`](permissions.md#history)). `s` is the state, `v` the numeric
value (of `attribute` if given, else of the state), `a` the raw attribute value. The app downsamples to
`maxPoints` per entity (≤ 1000, first and last kept). A window without `end` stays live: later state changes
are appended and, with `hours`, points older than the window are dropped. `ELIMIT`: window over 31 days.

## useStatistics

```ts
const { data } = useStatistics(ids, { period: "hour", hours: 24, types?: ["change"] });
// data: { [statistic_id]: { start, end, mean?, min?, max?, sum?, state?, change? }[] }
```

Long-term statistics (the energy dashboard's data), needs `permissions.history`. `period`: `5minute`, `hour`,
`day`, `week`, `month`. Measurements carry mean/min/max, counters sum/state/change. `EINVALID`: unknown period
or type; `ELIMIT`: over 31 days or more than 1000 buckets.

## useLogbook

```ts
const { data } = useLogbook(ids, { hours: 24 });
// data: { when, entity_id, state, cause?: { kind: "user" | "automation" | "script" | "service", name? } }[]
```

State changes, oldest first (at most 500, the newest kept); needs `permissions.history`. `cause.name` is the
automation's or script's name; people are never named.

## useForecast

```ts
const { forecast, error, loading } = useForecast("weather.home", "daily" | "hourly" | "twice_daily");
```

Live forecast of a readable `weather` entity (HA's `weather/subscribe_forecast`): items `{ datetime, condition,
temperature, templow?, precipitation?, precipitation_probability?, humidity?, wind_speed?, wind_bearing?,
is_daytime? }`. The first forecast arrives right after subscribing, updates when HA has new data. Counts as one
of the card's subscriptions. `EINVALID`: not a weather entity or unsupported type.

## useTemplate

```ts
const { result, error, loading } = useTemplate("secondary", { variables: { config } });
```

Renders the Home Assistant template (Jinja) found in the card config at a path (`name`, `entities[2].state`),
live: `result` updates when an entity the template reads changes. The plugin only points at its config,
never sends template text; needs `permissions.templates` and counts as one subscription. Text without
`{{ }}`/`{% %}` comes back as it is. `variables` are plain values the template can use. `EINVALID`: no string
at the path or over 4096 characters; `EFAILED`: HA couldn't render it (no detail: HA's message can quote states
the card may not read). In `@homatic/testing` a Jinja subset
renders against the fixture entities (`renderMockTemplate`); give anything else a `templates` fixture.

## useLayout

```ts
const { width, viewportWidth, viewportHeight } = useLayout();
```

The card's width and the app window's size in points (SDK 0.2.1). Re-renders on rotation, iPad split view or a
wider dashboard column. For layouts that depend on space: a carousel showing as many cards as fit, a config's
CSS `@media (min-width: …)` rules, hiding a value on narrow rows. Older apps report an iPhone-sized default
(358 in 390×844). In `@homatic/testing`: the `layout` option and `setLayout()`.

## useUserMatch

```ts
const { data } = useUserMatch("states");   // data: { match: "Anna" | null, isAdmin: boolean }
```

Which entry of the card's **own config** names the signed-in user (SDK 0.2.1): `configPath` points at a map
(its keys are compared), a list of strings, or a string; an entry matches the user's display name or user id.
The plugin learns only which of the entries the user wrote matched, and whether the user is an administrator,
never the name itself. For per-user cards like state-switch `entity: user`. `EINVALID`: nothing usable at the
path. In `@homatic/testing`: the `user` option (default `{ id: "u1", name: "Anna", isAdmin: true }`).

## useCalendarEvents

```ts
const { data } = useCalendarEvents(ids, { days: 7 } | { start, end });
// data: { calendar, summary, start, end, allDay, location?, description? }[]
```

Events of readable calendars, sorted by start (`days` counts from the start of today). `calendar` is a
**sensitive domain**: the manifest lists it in `entities.sensitiveDomains`. Timed events have ISO date-times,
all-day events `YYYY-MM-DD` dates (end exclusive). `ELIMIT`: window over 62 days.

## useAction

```ts
const run = useAction();
await run(config.tap_action, entityId);
```

Performs a Lovelace action config the way the app's own cards do. `toggle` (readable entity, and the manifest
allows `<domain>.toggle` or `homeassistant.toggle`), `perform-action` / `call-service` (same rules as
`useService`, targets must be readable), `more-info` (the app's sheet, readable entity), `navigate` (an app
path such as `/lovelace/1` or `#anchor`). `url` rejects with `EDENIED`, unknown actions with `EINVALID`;
`none` or a missing config do nothing. The entity comes from the action's `entity`, else from `run`'s
second argument. A `confirmation` is shown by the app before running.

## useEntities

```ts
const batteries = useEntities({ domain: "sensor", deviceClass: "battery", area?: "kitchen" });
```

The card's readable entities matching the filter, sorted by id, live. It only filters what the card can
already see; a whole-home card asks for [`entities.domains`](permissions.md#entities) in its manifest. `area`
loads the areas once (like `useAreas`).

## useAreas

```ts
const { data } = useAreas();
// data: { areas: { area_id, name, floor_id, icon, entities }[], floors: { floor_id, name, level, icon }[] }
```

Areas and floors holding at least one of the card's readable entities; `entities` lists only those. Other
areas stay hidden.

## useDevice

```ts
const { data } = useDevice("printer");   // config: { printer: <device id> }
// data: { id, name, manufacturer, model, entities: { entity_id, translation_key, platform }[] }
```

SDK 0.2.4. The Home Assistant device whose id the card config holds at the path, for cards configured with a
device instead of entities (the Bambu Lab cards). The path must be one of the manifest's `entities.devices.keys`
(`EDENIED` otherwise); `entities` lists the device's entities of `entities.devices.domains`, which the card can read,
with the integration's `translation_key`, so a card can find "the print progress sensor" without guessing ids.
`EFAILED` when HA has no such device.

## useNow

```ts
const now = useNow(60_000);   // epoch ms
```

The current time, updated every `intervalMs` (at least 1000), aligned to whole intervals, so a minute clock
flips on the minute. In `@homatic/testing` the clock is pinned (`now` option, `advance(ms)`).

## Entity helpers

```ts
import { entityIcon, stateActive } from "@homatic/sdk";
<Icon name={entityIcon(e)} color={stateActive(e) ? "on" : "secondary"} />
```

Plain functions (SDK 0.2.1), not hooks. `entityIcon(e)`: the entity's `icon` attribute, else Home Assistant's
default for its domain, device class and state (an open door, a battery at 40 %, a light that is off).
`stateActive(e)`: whether HA would draw it as on (lights on, covers open, media playing, climate not off…);
sensors and other value entities never are.

## Not available yet

`useRelatedEntity`, `useLocalization`: **planned**.
