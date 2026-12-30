# Changelog

All SDK packages share one version. While the SDK is 0.x, a minor bump (0.1 → 0.2) may break plugins; see
[docs/versioning.md](docs/versioning.md). Each entry lists **Breaking**, **Added**, **Fixed** and the protocol
version.

## 0.2.6 (unreleased)

Protocol 1 (unchanged).

**Added**
- Manifest `cardChrome`: `"none"` asks the app not to draw its card background and padding around the plugin, for
  container cards (swipe, stack) whose children are cards themselves. Default `"card"`. The storybook draws it the
  same way.

## 0.2.5

Protocol 1 (unchanged).

**Added**
- `Pager` primitive: native-owned paging over its children (`index`, `onIndexChange`, `axis`, `pagesVisible`,
  `spacing`, `loop`); the host moves the pages under the finger and slides to a changed `index`.
  `@homatic/testing`: `page(node, index)`.

## 0.2.4

Protocol 1 (unchanged).

**Added**
- Manifest `permissions.entities.devices` (`keys`, `domains`) and `useDevice(configPath)`: cards configured with a
  Home Assistant device id (the Bambu Lab cards: `printer: <device id>`) read that device's entities of the listed
  domains and get them with their registry `translation_key` (request kind `device`). Never sensitive domains.
  `@homatic/testing`: `devices` fixture (`MockDevice`).
- A service call may name a `device_id` (in `data` or `target`) the card holds through `entities.devices`; other
  device, area, floor and label targets stay denied (the mock now enforces those too).
- `cardTypes`, `rowTypes` and `featureTypes` may contain `_` (`custom:ha-bambulab-print_status-card`).

## 0.2.3

Protocol 1 (unchanged).

**Added**
- Manifest `permissions.entities.prefixes` (`keys`, `domains`): entity id prefixes from the card config, for cards
  that build ids from a device prefix (jk-bms-card: `prefix: jk_bms` → `sensor.jk_bms_total_voltage`). Never
  sensitive domains; prefixes need at least 4 characters. `@homatic/testing` exports `parseEntityPrefix`.
- `ChildCard overrides`: JSON values replacing templated (`${…}`) strings of the child card's config, for
  config-template-card. The app refuses overrides through or holding action keys and values naming entities the
  card can't read. `@homatic/testing` exports `applyChildOverrides`; `childCard()` reports `dropped` paths.

## 0.2.2

Protocol 1 (unchanged).

**Added**
- `Image live`: a granted camera's live stream (HLS, else MJPEG), drawn by the app's camera player.
- `Image frigateEvent` / `frigateMedia` and the `frigate` integration profile (`frigate/events/get`,
  `frigate/event/retain`, `frigate/ptz/info`) for Frigate NVR events of the card's cameras. The mock only shows
  event ids the fake `frigate` integration returned.
- `RadarMap`: a host-drawn weather radar (Apple Maps + RainViewer frames) behind the new manifest permission
  `weatherRadar`.

## 0.2.1

Protocol 1 (unchanged).

**Added**
- `useTemplate(configPath, { variables })`: live Home Assistant template from the card's own config (request kind
  `template`, manifest `permissions.templates`, limits `maxTemplateLength`/`maxTemplateResult`). `@homatic/testing`
  renders a Jinja subset (`renderMockTemplate`) or takes a `templates` fixture.
- Config paths (`ChildCard.configPath`, `useTemplate`) take quoted keys: `states["Not home"]`, `["title-card"]`.
- `ChildCard as="row"`: an entities-card row from the config (an entity id, `{entity, …}` or `{type, …}`), drawn
  by the app like in an entities card.
- `useLayout()`: the card's width and the window size (state patch `layout`; `@homatic/testing` `layout` option
  and `setLayout()`; the storybook width switch sets it).
- `entityIcon(entity)` and `stateActive(entity)`: Home Assistant's default icon (domain, device class, state) and
  "on" look, so plugins don't each keep their own icon table.
- `useUserMatch(configPath)`: which config entry names the signed-in user, plus `isAdmin` (request kind
  `user.match`), without revealing the name.

- `ForecastItem` types HA's other forecast fields (`apparent_temperature`, `dew_point`, `pressure`,
  `wind_gust_speed`, `ozone`) and passes integration-specific ones through.
- `useServiceResponse()`: service calls that return HA's response data (`todo.get_items`, queues, searches) under
  the `useService` rules; `@homatic/testing` `serviceResponses`. Answers over 256 KB are `ELIMIT`. The mock now also refuses unreadable service
  targets, like the app.
- `Pressable.onPressStart` / `onPressEnd` (finger down / up) for hold-to-repeat and momentary buttons;
  `@homatic/testing` `pressStart` / `pressEnd`.
- `Pressable.onDragLocation`: the finger's point while dragging (`changed`, throttled) and on release (`ended`), for
  dials and colour wheels; `@homatic/testing` `drag(n, points)` / `dragAt`.
- `Slider.thumb: false` draws a fill bar without a knob (slider-button-card), and `thickness` goes up to 480 for
  card-sized sliders.

**Changed**
- Manifest `configKeys` and `servicesFromConfig.keys` take keys of any case and with dashes (`groupEntity`, `weather-entity`), `*` and `list[]`, up to
  8 levels (ultra-card's nested modules and action targets); 32 entity paths, 24 service paths.

**Fixed**
- `arcPath` with a sweep of 360° or more draws an exact circle (two half arcs) at any start angle and centre;
  before, rounding could make the renderer pick the wrong centre.
- `@homatic/testing` grants entities only from `configKeys` (or the default paths), like the app; before, any
  entity id anywhere in the config was readable.
- `@homatic/testing` applies these grants to plugins with integration profiles too; before, listing any profile
  made every fixture entity readable. A profile's extra entities come from its mock's `readable` (`scheduler`:
  `switch.schedule_*`).
- `forceLayout` runs unbounded and then scales the result to fill the frame (around the pinned node, if there is
  one). Before, nodes were clamped on every step, which piled most nodes of a 40+ node tree onto the border. With
  two or more pinned nodes it still clamps.
- Storybook: line and area charts take their y range from the data like the app; only bars include 0.
- Storybook: a story's own `theme` and `layout.width` win over the toolbar (the frame grows to fit a wider card);
  before, the toolbar overrode the theme and a wider card overflowed the frame.
- `@homatic/testing` enforces `servicesFromConfig` and the never-granted service domains (`homeassistant.*`,
  `notify.*` from config, …) like the app; before, config-named services were always denied.
- Storybook: an overflowing row shares its width like the app (short labels and values stay whole, the longest text
  is cut) instead of shrinking every child in proportion; a fixed `width`/`height` wins over greedy content; a
  scroll view neither squeezes nor stretches its content; sized image placeholders keep their frame.
- Storybook: `mountStory()` and `./web/storybook.css` are exported, so other pages (the app's plugin gallery
  checks) can render one story the same way.
- Docs: `Icon` `mdi:*` draws Material Design Icons 7.4, the same glyphs in the app and the storybook.

## 0.2.0

Protocol 1 (unchanged; every addition is new primitives, props, request kinds and manifest fields). Plugins need
`"sdk": "^0.2.0"` to use them; an app with the 0.2 runtime is the native round that follows.

**Breaking**
- `calendar` is a sensitive domain: reading `calendar.*` entities (and `useCalendarEvents`) needs
  `entities.sensitiveDomains: ["calendar"]`.

**Added**
- Prop kinds `color` (theme token or `#rrggbb[aa]`) and `data` (structured JSON with its own shape and byte limit).
  Common style: `background`/`color` take any colour; new `backgroundOpacity`, `borderColor`, `borderWidth`,
  `width`, `height`, `fillWidth`, `fillHeight`. `Text`: `size`, `monospacedDigit`, `alignment`. `Icon` takes
  non-`mdi:` icon sets (the app draws a fallback for unknown ones).
- Primitives `ZStack`, `ScrollView`, `Pressable`, `Swipe`, `Slider`, `Picker`, `DatePicker`, `TextField`,
  `Progress`, `Path`, `Chart`, `Image`, `Modal`, `ChildCard`; no planned primitives are left. See
  [docs/primitives.md](docs/primitives.md). Deviations from the original plan: `Swipe` also has `onPress`,
  `TextField` also has `onChange`, and `Chart`'s `onSelect` gets `{ series, index }`.
- Shape helpers (plain JS, no protocol change): `arcPath`, `ringSegments`, `polylinePath`, `sankeyLayout`,
  `forceLayout`.
- Hooks `useHistory`, `useStatistics`, `useLogbook`, `useForecast`, `useCalendarEvents`, `useAction`, `useEntities`,
  `useAreas`, `useNow`, with request kinds `history`, `statistics`, `logbook`, `forecast`, `calendar`, `action`,
  `areas`. See [docs/hooks.md](docs/hooks.md).
- Manifest: `permissions.history`, `entities.domains` (whole-domain grants, never sensitive ones), `rowTypes`
  (entity rows) and `featureTypes` (tile-card features).
- Limits for the new hooks and primitives (history window and points, statistics rows, logbook and calendar
  entries, chart points/series and `maxChartBytes` = 96 KB, path bytes, picker options, image bytes, `useNow`
  interval).
- Integration profiles `alarmo`, `z2m_networkmap`, `xiaomi_map`, `dreame_map` (version 1,
  pending in the app). Profiles can now constrain service calls (`services` in `schemas/profiles.json`, shown in
  [docs/permissions.md](docs/permissions.md)). No `better_thermostat` profile: its climate attributes and the normal
  climate services are enough. No `music_assistant` profile: the app supports Music Assistant natively.
- `@homatic/testing`: fixtures `history`, `statistics`, `logbook`, `forecasts`, `calendars`, `areas`, `floors`,
  `now`, `childCards` (records or generator functions); interactions `slide`, `pick`, `type`, `longPress`,
  `doubleTap`, `tapAt`, `swipe`, `select`, `dismiss`, `advance`, `childCard`, and the `actions` log; `mock` entity
  builders and deterministic data generators shared with the app's demo mode. The mock now enforces readable
  entities, sensitive domains, `entities.domains`, `permissions.history`, the `useAction` rules and that a `Modal`
  opens only after a user interaction. See [docs/testing.md](docs/testing.md).
- Storybook draws every new primitive (simplified DOM/SVG).

## 0.1.4

Protocol 1.

**Fixed**
- Storybook layout: a stack holding a full-width row (an `HStack` with a `Spacer`) now takes the full width too,
  as in the app, instead of shrinking to its content.

## 0.1.3

Protocol 1.

**Added**
- `@homatic/storybook` and `homatic storybook [--plugins <dir>] [--port 6006] [--out <dir>] [--only <ids>]`: a web
  page with each plugin's cards in the scenarios of its `stories.tsx`, drawn like the app (light/dark, en/hu,
  390/600 pt), with the service calls and bridge requests the card makes. Serves with rebuild-on-change or writes a
  static site that runs under a strict CSP with Trusted Types. See [docs/storybook.md](docs/storybook.md).
- `@homatic/testing`: `Story`, `defineStories`, `renderStory`, the `onCommit` render option, `SchemaError`.

**Fixed**
- `@homatic/testing` now checks every op against the primitive schema, as the docs promised: unknown primitives or
  props, values out of range, text outside `Text`/`Button` and children of leaf primitives fail the render.

## 0.1.2

Protocol 1.

**Added**
- Integration profile `scheduler` (version 1): list and read schedules of the Scheduler integration, edit the ones
  that only target the card's entities, turn them on or off. Needs an app with this profile; older apps show such
  plugins as incompatible because of the `sdk` range.
- `useLocale()`: the app's language and 12/24-hour clock. The host pushes `locale` with the init state.
- `@homatic/testing`: `render(..., { locale })`.

## 0.1.1

Protocol 1.

**Changed**
- Integration profile `homatic_hello` is no longer DEBUG-only: plugins using it can be published to prod. It still
  only does something on mock and demo servers.

## 0.1.0

First preview, protocol 1.

**Added**
- Primitives: `VStack`, `HStack`, `Text`, `Icon`, `Button`, `Toggle`, `Spacer`, with padding, background,
  corner radius and opacity.
- Hooks: `useConfig`, `useEntity`, `useService`, `useStorage`, `useTheme`, `useRequest`, `useSubscription`,
  `useApi`.
- Manifest v1 with default-deny permissions: entities from declared config keys, explicit sensitive domains,
  services, services from config keys, storage, integration profiles. `network` and `entities.related` are
  reserved (rejected by `homatic validate`).
- `@homatic/testing`: render against a mock Home Assistant that enforces services, storage and integrations.
- `@homatic/cli`: `build` (React and the SDK come from the app's runtime), `validate`, deterministic `pack`.
- `homatic-runtime.js` prelude, reproducible builds, JSON Schemas for the manifest and primitives.
