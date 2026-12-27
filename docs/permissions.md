# Permissions

> **Status:** experimental (manifest v1) · Available since: SDK 0.1

A plugin starts with **no access**. Everything it can read or do comes from `permissions` in its
[manifest](manifest.md), shown to the user before install, and enforced by the app (Swift, outside the JS
sandbox) on every request, per card. What a card can access also depends on **that card's config**: the same
plugin on two cards sees two different sets of entities.

A request outside the permissions rejects with `HomaticError` code `EDENIED`. An entity the card may not
read looks `unavailable` with no attributes (the plugin can't tell "forbidden" from "missing").

| Permission | Grants | Status |
| --- | --- | --- |
| [`entities`](#entities) | Read entities named in the card config | experimental |
| [`services`](#services) | Call listed services on those entities | experimental |
| [`servicesFromConfig`](#services-from-the-card-config) | Call services named in the card config | experimental |
| [`storage`](#storage) | Small key/value data | experimental |
| [`history`](#history) | History, statistics and logbook of readable entities | experimental (SDK 0.2) |
| [`templates`](#templates) | Render HA templates written in the card config | experimental (SDK 0.2.1) |
| [`weatherRadar`](#weather-radar) | Draw a `RadarMap` (the app loads RainViewer radar tiles) | experimental (SDK 0.2.2) |
| [`entities.domains`](#entities) | Every entity of a domain / device class | experimental (SDK 0.2) |
| [`integrations`](#integrations) | WS requests, events and REST of a supported integration | experimental |
| [`entities.related`](#related-entities-planned) | Entities of the same device | planned |
| [`network`](#network-planned) | HTTPS to listed domains | planned |

## Entities

```json
"entities": { "fromConfig": true, "configKeys": ["entity", "secondary.entity", "rows[].entity"] }
```

- `fromConfig: true` makes entity ids found **at `configKeys`** in the card's YAML readable. Nothing else in
  the config is scanned. A title that happens to look like `lock.front_door` grants nothing.
- `configKeys` paths: `key` (any case and dashes, e.g. `groupEntity`, `weather-entity`), nested `a.b`, list items `list[]`, objects inside
  lists `list[].key`, and `*` for "any key" (`*.entity`). Up to 8 levels, 32 paths. The value at the path may be a string or a list of strings.
  Default when omitted: `entity`, `entities[]`, `entities[].entity`, `*.entity`.
- `extra: ["sensor.sun_elevation"]` grants fixed entities regardless of config. Use it sparingly; it is shown
  separately in consent.
- `domains: [{ "domain": "sensor", "deviceClass": "battery" }]` (SDK 0.2) makes **every** entity of the domain
  (optionally of one device class) readable, for whole-home cards like a battery list or a status summary.
  It is its own consent line ("all battery sensors"). Sensitive domains can't be granted this way.
- `prefixes: { "keys": ["prefix", "packs[].prefix"], "domains": ["sensor", "switch", "binary_sensor"] }` (SDK
  0.2.3) is for cards that **build** entity ids from a device prefix the user writes, like jk-bms-card's
  `prefix: jk_bms` → `sensor.jk_bms_total_voltage`, `switch.jk_bms_charging`. The value at each key is a prefix
  (`jk_bms`, or `sensor.jk_bms` for that domain only; at least 4 characters of `a-z 0-9 _`), and every entity of
  the listed domains whose object id starts with `<prefix>_` (or with the prefix itself when it ends in `_`, like
  `sensor.pack_cell_voltage_`) is readable. Sensitive domains can't be granted this way. Its own consent line
  ("entities starting with jk_bms_").
- `devices: { "keys": ["printer"], "domains": ["sensor", "binary_sensor", "image", "button"] }` (SDK 0.2.4) is for
  cards configured with a Home Assistant **device id** (`printer: 2f1c…`) instead of entities, like the Bambu Lab
  cards. The device's entities of the listed domains are readable, and [`useDevice`](hooks.md#usedevice) lists
  them with their registry `translation_key`. Only the device itself, not devices linked to it. Sensitive domains
  can't be granted this way. Its own consent line ("the sensors and buttons of the device P1S").
- **Sensitive domains** (`lock`, `alarm_control_panel`, `camera`, `person`, `device_tracker`, `siren`,
  `calendar` (from SDK 0.2), and `cover` with device class garage/gate/door) are **dropped** from the config
  scan unless listed in `sensitiveDomains`:

  ```json
  "entities": { "fromConfig": true, "configKeys": ["entity"], "sensitiveDomains": ["lock"] }
  ```

  The consent sheet lists sensitive entities by name, separately.

If the user later edits the card config to name more entities, access follows the config: the user wrote it.
Settings → Community extensions shows each card's current set.

## Services

```json
"services": ["light.toggle", "light.turn_on", "light.turn_off"]
```

- Exact `domain.service` names only, no wildcards.
- Every call must target entities explicitly (`entity_id` in `data`, or `target: { entity_id }`), and every
  target must be readable by that card. Calls without a target are denied.
- `area_id`, `device_id`, `label_id` and `floor_id` targets are denied (SDK 0.2.4: a `device_id` is allowed when it is
  a device the card holds through `entities.devices`, for services that take a device, like `bambu_lab.skip_objects`). So are template strings (`{{`, `{%`)
  anywhere in the service data.
- **Never granted, even if listed** (as a direct service call; `homeassistant.toggle` in `services` still allows `useAction` toggles, see [Actions](#actions)): `homeassistant.*`, `hassio.*`, `shell_command.*`, `rest_command.*`,
  `pyscript.*`, `recorder.*`, `system_log.*`.
- Calls go through the app's normal action handling: the card shows a spinner when HA is slow and a toast if it
  fails; the promise rejects with `EFAILED`.

### Services from the card config

Cards with configurable actions (for example a custom button calling `script.movie_mode`) can be allowed to call
services **named in the card config** at specific keys:

```json
"servicesFromConfig": { "keys": ["buttons[].service", "tap_action.service"] }
```

Never granted this way: everything in the list above, plus `notify.*`, `persistent_notification.*`,
`script.turn_on`, `automation.trigger`, `automation.turn_on`, and services of sensitive domains or `cover`
(those must be listed in `services` explicitly). Target rules are the same.

## Storage

```json
"storage": 4096
```

Bytes of JSON for `useStorage`, shared by all cards of the plugin, kept **per Home Assistant server**,
deleted when the plugin is removed. Writes over the cap reject with `ELIMIT`. Maximum 65536. Don't store
secrets: it isn't encrypted beyond iOS data protection.

## History

```json
"history": true
```

Lets the card read the recorded history, long-term statistics and logbook of the entities it can read
([`useHistory`, `useStatistics`, `useLogbook`](hooks.md#data-hooks-sdk-02)). Without it those requests reject
with `EDENIED`. Windows are capped at 31 days; the app downsamples and rate-limits. Shown as its own consent
line ("past values of these entities"). Calendars need no flag but are a sensitive domain, forecasts need only
a readable `weather` entity, and areas (`useAreas`) only reveal areas holding a readable entity.

## Templates

```json
"templates": true
```

Lets the card render Home Assistant templates **that the user wrote into the card config**
([`useTemplate`](hooks.md#usetemplate)), like template-entity-row's `state: "{{ … }}"`. The plugin passes only
a config path (same rule as `ChildCard`), never template text, so it can't build a template that reads
something the user didn't ask for. HA renders it with the user's access: a template may show any entity the
user names in it, and the result is all the plugin sees. Each template is one live subscription (at most 8
per card, rate-limited like every request); templates over 4096 characters are refused. Shown as its own
consent line ("templates from this card's settings").

## Weather radar

```json
"weatherRadar": true
```

Lets the card draw a [`RadarMap`](primitives.md#radarmap): the app (not the plugin) loads Apple Maps and
RainViewer's past radar frames for the area shown. RainViewer sees the tile coordinates of that area and the
device's IP address, never the Home Assistant instance or the user; the plugin never gets the map, the tiles
or the home location (the default centre). Without the permission the app shows a placeholder (the mock fails
the render). Shown as its own consent line ("weather radar from RainViewer").

## Actions

`useAction` runs Lovelace action configs (`tap_action`…) under the existing rules: `toggle` needs the entity's
`<domain>.toggle` (or `homeassistant.toggle`) in `services`; `perform-action`/`call-service` the service, like
`useService`; `more-info` and `toggle` a readable entity; `navigate` stays inside the app. `url` (opening a
browser or app) is never allowed.

## Integrations

```json
"integrations": ["homatic_hello"]
```

Some cards need more than entities and services: a custom integration's WebSocket commands, its events, or
its REST endpoints (scheduler-card is the motivating example). Plugins can't send arbitrary messages. Instead
they name an **integration profile**, which is defined **in the app** and reviewed with the app:

- which WS message types may be sent, each with a request validator;
- which event types may be subscribed to;
- which REST `method + path` pairs may be called, each with a body validator;
- a **response/event filter** that strips data about entities the card can't read;
- the consent text, including indirect effects (for example "can create schedules that later run actions on
  these entities").

Validators are allow-lists: unknown keys are rejected, entity references may only appear in known fields and
must be readable by the card, and area/device/label targets and templates are denied as for services.
REST calls go only to the connected HA server, to the exact path, and never follow redirects. The plugin never
sees the access token.

Some profiles also **derive** access from their responses. For example, `scheduler` makes the switch entity of each
schedule the card may see readable for that card (so it can show and toggle it), and only schedules the card has
seen can be edited. The derived access never reaches beyond what the profile's filter let through.

A profile is versioned. If an app update widens a profile, users of plugins with that profile are asked
again.

Need an integration that has no profile? Open an issue in the SDK repo describing the commands, events and
endpoints the card uses. A profile ships with an app release.

Hooks: [`useRequest`](hooks.md#userequest), [`useSubscription`](hooks.md#usesubscription),
[`useApi`](hooks.md#useapi).

### Available profiles

<!-- generated:profiles -->
<!-- Do not edit: npm run docs:gen -->

#### `homatic_hello`

Status: **experimental** · version 1 · since SDK 0.1 / app 0.x (all builds from SDK 0.1.1)

Test integration used by the hello-world plugin and the SDK tests. Only exists in mock and demo servers; on a real Home Assistant its calls simply fail.

Consent text: “Read a greeting from the Homatic Hello test integration and send it waves for the card's entities.”

| Kind | Allowed | Validation |
| --- | --- | --- |
| WS request | `homatic_hello/greeting` | fields: none |
| Event subscription | `homatic_hello_updated` | payload filtered to the card's entities |
| REST | `POST /api/homatic_hello/wave` | body: { entity_id: <allowed entity> } |

#### `scheduler`

Status: **experimental** · version 1 · since SDK 0.1.2 / app 0.2.0 (20)

Scheduler integration (nielsfaber/scheduler-component, v3). A card sees only schedules whose actions and conditions all target its own entities; it can edit those and turn them on or off (their `switch.schedule_*` entities become readable for the card, and `switch.turn_on`/`switch.turn_off` callable on them when the manifest lists those services). Creating and deleting schedules is not part of version 1.

Consent text: “Read and edit schedules whose actions only target this card's entities, and turn them on or off. Schedules then run these actions later on their own.”

| Kind | Allowed | Validation |
| --- | --- | --- |
| WS request | `scheduler` | fields: none |
| WS request | `scheduler/item` | fields: { schedule_id: <visible schedule> } |
| Event subscription | `scheduler_updated` | payload filtered to the card's entities |
| REST | `POST /api/scheduler/edit` | body: { schedule_id: <visible schedule>, name?, weekdays?, timeslots?: [{ start, stop?, actions: [{ service: <same domain as entity>, entity_id: <allowed entity>, service_data?: <scalars> }], conditions?: [{ entity_id: <allowed entity>, attribute?, value, match_type }], condition_type?, track_conditions? }] (≤ 24), repeat_type?, start_date?, end_date?, tags? } |

#### `alarmo`

Status: **experimental** · version 1 · since SDK 0.2.0 / app 0.2.0 (22)

Alarmo (nielsfaber/alarmo). A card sees the code settings and arm modes of the areas whose alarm_control_panel entity it can read (the manifest needs `sensitiveDomains: ["alarm_control_panel"]`); users, codes, sensors and automations stay hidden. Arming and disarming go through `alarmo.arm`/`alarmo.disarm` (listed in permissions.services); the typed code is passed to HA once and never stored or logged by the app.

Consent text: “Read the alarm's arm modes and code settings, and arm or disarm it with the code you type.”

| Kind | Allowed | Validation |
| --- | --- | --- |
| WS request | `alarmo/config` | fields: none (result: { code_arm_required, code_disarm_required, code_mode_change_required, code_format } only) |
| WS request | `alarmo/areas` | fields: none (result: areas of allowed entities: { area_id, name, entity_id, modes: { <mode>: { enabled, exit_time, entry_time } } }) |
| WS request | `alarmo/countdown` | fields: { entity_id: <allowed entity> } |
| WS request | `alarmo/ready_to_arm_modes` | fields: { entity_id: <allowed entity> } |
| Service call | `alarmo.arm` | data: { entity_id: <allowed entity>, mode: away\|home\|night\|custom\|vacation, code?: string ≤ 32, skip_delay?: boolean, force?: boolean } (must also be in `permissions.services`) |
| Service call | `alarmo.disarm` | data: { entity_id: <allowed entity>, code?: string ≤ 32 } (must also be in `permissions.services`) |

#### `z2m_networkmap`

Status: **experimental** · version 1 · since SDK 0.2.0 / app 0.2.0 (22), not yet tried on a live install

Zigbee2MQTT network map. The app publishes the networkmap request on `<base>/bridge/request/networkmap` and returns the matching `<base>/bridge/response/networkmap` payload (timeout 60 s); no other MQTT topic can be published or read. `<base>` is the card config's `base_topic` (default `zigbee2mqtt`, letters/digits/_/- only).

Consent text: “Ask Zigbee2MQTT for the Zigbee network map (devices, links and signal quality).”

| Kind | Allowed | Validation |
| --- | --- | --- |
| WS request | `z2m_networkmap/get` | fields: { base_topic?: string, routes?: boolean } → { nodes, links } of the raw networkmap |

#### `xiaomi_map`

Status: **experimental** · version 1 · since SDK 0.2.0 / app 0.2.0 (22), not yet tried on a live install

Vacuum maps of Xiaomi Cloud Map Extractor (camera) with xiaomi_miio / roborock vacuums. A card whose config names the map camera reads its calibration_points, rooms and the map size from the camera's attributes without being granted the camera itself (the map image is an `Image` of the camera, which needs `sensitiveDomains: ["camera"]`). Cleaning goes through the segment/zone/goto services listed below, on the card's readable vacuum, with numeric arguments only.

Consent text: “Read the vacuum map's calibration and rooms, and start room, zone or spot cleaning.”

| Kind | Allowed | Validation |
| --- | --- | --- |
| WS request | `xiaomi_map/calibration` | fields: { entity_id: <camera named in config> } → { calibration_points, rooms?, image: { width, height } } |
| Service call | `xiaomi_miio.vacuum_clean_segment` | data: { entity_id: <allowed vacuum>, segments: int[] ≤ 32 } (must also be in `permissions.services`) |
| Service call | `xiaomi_miio.vacuum_clean_zone` | data: { entity_id: <allowed vacuum>, zone: [x1, y1, x2, y2][] ≤ 5, repeats: 1–3 } (must also be in `permissions.services`) |
| Service call | `xiaomi_miio.vacuum_goto` | data: { entity_id: <allowed vacuum>, x_coord: int, y_coord: int } (must also be in `permissions.services`) |
| Service call | `roborock.vacuum_clean_segment` | data: { entity_id: <allowed vacuum>, segments: int[] ≤ 32, repeats?: 1–3 } (must also be in `permissions.services`) |

#### `dreame_map`

Status: **experimental** · version 1 · since SDK 0.2.0 / app 0.2.0 (22), not yet tried on a live install

Vacuum maps of the Dreame integration (Tasshack/dreame-vacuum). A card reads the map camera's calibration_points and the vacuum's rooms (both attributes) as with xiaomi_map; cleaning goes through the segment/zone/goto services below on the card's readable vacuum, with numeric arguments only.

Consent text: “Read the vacuum map's calibration and rooms, and start room, zone or spot cleaning.”

| Kind | Allowed | Validation |
| --- | --- | --- |
| WS request | `dreame_map/calibration` | fields: { entity_id: <camera named in config> } → { calibration_points, rooms?, image: { width, height } } |
| Service call | `dreame_vacuum.vacuum_clean_segment` | data: { entity_id: <allowed vacuum>, segments: int[] ≤ 32, repeats?: 1–3, suction_level?: 0–3, water_volume?: 1–3 } (must also be in `permissions.services`) |
| Service call | `dreame_vacuum.vacuum_clean_zone` | data: { entity_id: <allowed vacuum>, zone: [x1, y1, x2, y2][] ≤ 5, repeats?: 1–3 } (must also be in `permissions.services`) |
| Service call | `dreame_vacuum.vacuum_goto` | data: { entity_id: <allowed vacuum>, x: int, y: int } (must also be in `permissions.services`) |

#### `frigate`

Status: **experimental** · version 1 · since SDK 0.2.2 / app 0.2.x, not yet tried on a live install

Frigate NVR events through the Frigate integration (blakeblackshear/frigate-hass-integration). Only cameras the card may read count: a camera entity granted through `sensitiveDomains: ["camera"]` whose `camera_name` and `client_id` attributes (set by the Frigate integration) name the Frigate camera and instance. Event lists are limited to those cameras; the app remembers the event ids it returned, and only those can be shown with `Image frigateEvent` (thumbnail, snapshot or clip, loaded by the app) or marked as favourites. PTZ goes through the plain `frigate.ptz` service on the granted camera.

Consent text: “Read Frigate events (detections, snapshots and clips) of the cameras on this card, and mark them as favourites.”

| Kind | Allowed | Validation |
| --- | --- | --- |
| WS request | `frigate/events/get` | fields: { instance_id, cameras: <granted Frigate camera names>[] ≤ 16, labels?: string[], zones?: string[], after?: epoch s, before?: epoch s, limit?: 1–100, has_clip?: bool, has_snapshot?: bool, favorites?: bool } → [{ id, camera, label, sub_label?, zones, start_time, end_time?, has_clip, has_snapshot, retain_indefinitely, top_score? }] (thumbnails stripped) |
| WS request | `frigate/event/retain` | fields: { instance_id, event_id: <returned before>, retain: bool } → null |
| WS request | `frigate/ptz/info` | fields: { instance_id, camera: <granted Frigate camera name> } → { features, presets } |

<!-- /generated -->

## Related entities (planned)

`entities.related: ["remote"]` will grant entities of the same device as a readable entity (for example the
`remote.*` entity of a TV's `media_player`). Rejected by `homatic validate` until the app supports it.

## Network (planned)

```json
"network": { "domains": [{ "host": "api.rainviewer.com", "purpose": "Radar map tiles" }] }
```

Planned rules: HTTPS only, exact hosts, no redirects to other hosts, no private/LAN/loopback addresses (also
after DNS resolution), no cookies or credentials, response size caps, every domain and purpose shown in
consent. Until then `homatic validate` and registry CI reject manifests that declare it.

## What is never available

Access tokens and credentials · arbitrary WebSocket messages or REST paths · the file system · other plugins'
data · the dashboard around the card · the user's location (except through `person`/`device_tracker`
entities granted as sensitive) · opening URLs or apps (`url` actions) · running in widgets, notifications or the background.

## What users see

Before install, the app shows a consent sheet (host UI; plugins can't draw into it) with the plugin's name,
author, version, license and source host, then, in plain language, every permission resolved for the cards on
the user's dashboard: the entity names, the services, storage, each integration profile's consent text, and
sensitive entities in their own section. The user chooses **Install** or **Skip** (for updates: **Update** or **Not now**). A skip is
remembered for that version, and the card then shows an **Install** button instead.

### Updates and re-consent

- An update whose permissions are a **subset** of what the user granted installs silently.
- A **larger** set (a new service, a new config key, a new profile, more storage, a sensitive domain) waits:
  the old version keeps running, and the consent sheet shows what's new.
- A revoked version stops at once; its cards show "Removed by Homatic: <reason>".

Settings → Community extensions lists installed plugins, with enable/disable, the current permissions per
card, update review, problem reporting and removal. Removing deletes the plugin, its storage and cached
cards.
