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
| [`integrations`](#integrations) | WS requests, events and REST of a supported integration | experimental |
| [`entities.related`](#related-entities-planned) | Entities of the same device | planned |
| [`network`](#network-planned) | HTTPS to listed domains | planned |

## Entities

```json
"entities": { "fromConfig": true, "configKeys": ["entity", "secondary.entity", "rows[].entity"] }
```

- `fromConfig: true` makes entity ids found **at `configKeys`** in the card's YAML readable. Nothing else in
  the config is scanned. A title that happens to look like `lock.front_door` grants nothing.
- `configKeys` paths: `key`, nested `a.b`, list items `list[]`, objects inside lists `list[].key`, and `*` for
  "any key" (`*.entity`). Up to 4 levels. The value at the path may be a string or a list of strings.
  Default when omitted: `entity`, `entities[]`, `entities[].entity`, `*.entity`.
- `extra: ["sensor.sun_elevation"]` grants fixed entities regardless of config. Use it sparingly; it is shown
  separately in consent.
- **Sensitive domains** (`lock`, `alarm_control_panel`, `camera`, `person`, `device_tracker`, `siren`, and
  `cover` with device class garage/gate/door) are **dropped** from the config scan unless listed in
  `sensitiveDomains`:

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
- `area_id`, `device_id`, `label_id` and `floor_id` targets are denied. So are template strings (`{{`, `{%`)
  anywhere in the service data.
- **Never granted, even if listed:** `homeassistant.*`, `hassio.*`, `shell_command.*`, `rest_command.*`,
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
entities granted as sensitive) · opening URLs or apps · running in widgets, notifications or the background.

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
