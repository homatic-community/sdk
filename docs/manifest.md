# Manifest (`manifest.json`)

> **Status:** experimental (manifest v1) · Available since: SDK 0.1

Every plugin has a `manifest.json` at its root. It is validated against
[`schemas/manifest.schema.json`](../schemas/manifest.schema.json) by `homatic validate`, by CI, and again by the
app after download. Unknown fields are errors. Permissions are **default-deny**: anything not listed is
refused. What each permission means is in [permissions.md](permissions.md).

## Example

```json
{
  "id": "hello",
  "name": "Homatic Hello",
  "version": "1.0.0",
  "description": "A hello-world card: a sensor reading, a light switch, a tap counter and a greeting from a test integration.",
  "author": { "name": "Homatic", "url": "https://homatic.app" },
  "license": "MIT",
  "source": "https://github.com/homatic-community/plugins/tree/main/plugins/hello",
  "cardTypes": ["custom:homatic-hello-card"],
  "sdk": "^0.2.0",
  "permissions": {
    "entities": { "fromConfig": true, "configKeys": ["sensor", "light"] },
    "services": ["light.toggle"],
    "storage": 4096,
    "integrations": ["homatic_hello"]
  }
}
```

## Rules beyond the schema

- `id` never changes; it is also the folder name in the plugins repo.
- `version` must increase with every published change, and equal `package.json`'s `version`. Published
  versions are immutable: the same version with different bytes is rejected.
- `sdk` is a semver range. The app only offers versions whose range includes its runtime version
  ([versioning.md](versioning.md)).
- `name`, `description` and `author.name` are shown as plain text (never markdown) in the consent sheet;
  control and bidi-override characters are stripped.
- `rowTypes` (SDK 0.2) are entity-row types: a row `type: custom:…` inside an `entities` card is rendered by
  the plugin, with the row's config as `useConfig()` and the same permission rules as a card. `featureTypes`
  are tile-card features (`features: [{ type: custom:… }]`), rendered under the tile with the tile's entity
  readable. A plugin still lists at least one `cardTypes` entry.
- `cardChrome: "none"` (SDK 0.2.6) drops the app's card background and padding around the plugin, for container
  cards whose children are cards with their own frame (a swipe or stack card). `useLayout().width` is then the
  full card width. Error states are still drawn in a card.
- Changing `permissions` in an update makes the app ask the user again if the new set is larger
  ([permissions.md](permissions.md#updates-and-re-consent)).

## Field reference

<!-- generated:manifest -->
<!-- Do not edit: npm run docs:gen -->

| Field | Required | Type | Meaning | Constraints |
| --- | --- | --- | --- | --- |
| `id` | yes | string | Unique plugin id; also the folder name in the plugins repo. Never changes. | pattern `^[a-z][a-z0-9-]{1,39}$` |
| `name` | yes | string | Display name shown in the consent sheet and Settings. | min length 1, max length 40 |
| `version` | yes | string | Semantic version (x.y.z, no pre-release tags). Must increase with every published change. | pattern `^(0\|[1-9][0-9]{0,3})\.(0\|[1-9][0-9]{0,3})\.(0\|[1-9][0-9]{0,3})$` |
| `description` | yes | string | One or two plain-text sentences. | min length 1, max length 280 |
| `author` | yes | object |  |  |
| `author.name` | yes | string |  | min length 1, max length 60 |
| `author.url` |  | string |  | pattern `^https://[^\s]{1,200}$` |
| `license` | yes | string | SPDX license identifier, e.g. MIT or Apache-2.0. | pattern `^[A-Za-z0-9.+-]{2,40}$` |
| `source` | yes | string | Public source URL (the plugin's folder in the plugins repo). | pattern `^https://[^\s]{1,200}$` |
| `cardTypes` | yes | array of string | Lovelace card types this plugin renders, e.g. custom:homatic-hello-card. | max 8 items, items: `^custom:[a-z0-9][a-z0-9_-]{1,60}$` |
| `rowTypes` |  | array of string | Entity-row types (an `entities` card row with `type: custom:…`) this plugin renders. The row gets the same root as a card; its config is the row config. | max 8 items, items: `^custom:[a-z0-9][a-z0-9_-]{1,60}$` |
| `featureTypes` |  | array of string | Tile-card feature types (`features: [{ type: custom:… }]`) this plugin renders, below the tile with the tile's entity. | max 8 items, items: `^custom:[a-z0-9][a-z0-9_-]{1,60}$` |
| `cardChrome` |  | `"card"` \| `"none"` | `card` (default): the app draws its card background and padding around the plugin. `none` (SDK 0.2.6): no frame, for container cards whose children are cards themselves (swipe, stack); the plugin's own content is drawn edge to edge. |  |
| `sdk` | yes | string | SDK/runtime range the plugin was built for, e.g. ^0.2.0. | pattern `^[0-9.^~<>= ]+$`, max length 40 |
| `permissions` | yes | object |  |  |
| `permissions.entities` |  | object |  |  |
| `permissions.entities.fromConfig` |  | boolean | Entities named in the card config (at configKeys) are readable. |  |
| `permissions.entities.configKeys` |  | array of string | Config paths scanned for entity ids: keys (any case), `list[]`, `*` for any key, up to 8 levels. Default: entity, entities[], entities[].entity, *.entity. | max 32 items, items: `^([A-Za-z_][A-Za-z0-9_-]{0,39}\|\*)(\[\])?(\.([A-Za-z_][A-Za-z0-9_-]{0,39}\|\*)(\[\])?){0,7}$` |
| `permissions.entities.related` |  | array of string | PLANNED: entities of these domains on the same device. Rejected until implemented. | max 8 items, items: `^[a-z_]{2,32}$` |
| `permissions.entities.extra` |  | array of any | Fixed entities, always readable. | max 32 items |
| `permissions.entities.domains` |  | array of object | Every entity of these domains (optionally only one device class) is readable, for whole-home cards like a battery list. Shown as its own consent line. Sensitive domains can't be granted this way. | max 8 items |
| `permissions.entities.prefixes` |  | object | Config paths holding entity id prefixes (SDK 0.2.3), for cards that build ids from a device prefix like `jk_bms` → `sensor.jk_bms_total_voltage`. Entities of `domains` whose object id starts with `<prefix>_` (or with the prefix when it ends in `_`) are readable. A prefix needs at least 4 characters; one written with a domain (`sensor.jk_bms`) grants only that domain. Sensitive domains can't be granted this way. Shown as its own consent line. |  |
| `permissions.entities.prefixes.keys` | yes | array of string |  | max 16 items, items: `^([A-Za-z_][A-Za-z0-9_-]{0,39}\|\*)(\[\])?(\.([A-Za-z_][A-Za-z0-9_-]{0,39}\|\*)(\[\])?){0,7}$` |
| `permissions.entities.prefixes.domains` | yes | array of string |  | max 8 items, items: `^(?!(lock\|alarm_control_panel\|camera\|person\|device_tracker\|cover\|siren\|calendar)$)[a-z_]{2,32}$` |
| `permissions.entities.devices` |  | object | Config paths holding Home Assistant device ids (SDK 0.2.4), for cards configured with a device like `printer: <device id>`. Entities of `domains` that belong to a named device are readable, and `useDevice(configPath)` lists them with their registry `translation_key`. Sensitive domains can't be granted this way. Shown as its own consent line. |  |
| `permissions.entities.devices.keys` | yes | array of string |  | max 16 items, items: `^([A-Za-z_][A-Za-z0-9_-]{0,39}\|\*)(\[\])?(\.([A-Za-z_][A-Za-z0-9_-]{0,39}\|\*)(\[\])?){0,7}$` |
| `permissions.entities.devices.domains` | yes | array of string |  | max 8 items, items: `^(?!(lock\|alarm_control_panel\|camera\|person\|device_tracker\|cover\|siren\|calendar)$)[a-z_]{2,32}$` |
| `permissions.entities.sensitiveDomains` |  | array of `"lock"` \| `"alarm_control_panel"` \| `"camera"` \| `"person"` \| `"device_tracker"` \| `"cover"` \| `"siren"` \| `"calendar"` | Sensitive domains the plugin may read from the config (locks, alarms, cameras, people, trackers, garage/gate/door covers, sirens, calendars). Shown separately in consent. | max 8 items |
| `permissions.services` |  | array of string | domain.service calls the plugin may make. Targets must be allowed entities. | max 64 items, items: `^[a-z_][a-z0-9_]{0,63}\.[a-z_][a-z0-9_]{0,63}$` |
| `permissions.servicesFromConfig` |  | object | Config paths (same grammar as configKeys, `*` and `list[]` allowed) whose `domain.service` strings are also allowed (e.g. tap_action.perform_action). Dangerous domains are never granted. |  |
| `permissions.servicesFromConfig.keys` | yes | array of string |  | max 24 items, items: `^([A-Za-z_][A-Za-z0-9_-]{0,39}\|\*)(\[\])?(\.([A-Za-z_][A-Za-z0-9_-]{0,39}\|\*)(\[\])?){0,7}$` |
| `permissions.storage` |  | integer | Bytes of persistent key/value storage. | ≥ 0, ≤ 65536 |
| `permissions.history` |  | boolean | Recorded history, long-term statistics and the logbook of the readable entities (useHistory, useStatistics, useLogbook). Shown as its own consent line. |  |
| `permissions.templates` |  | boolean | Home Assistant templates written in the card config (useTemplate). HA renders them with the user's access, so a template can show any entity the user names in it; the plugin can only point at its config, never send its own template. Shown as its own consent line. |  |
| `permissions.weatherRadar` |  | boolean | Draw a RadarMap: the app loads Apple Maps and RainViewer radar tiles for the area shown (RainViewer sees that area, never who asks). Shown as its own consent line. |  |
| `permissions.integrations` |  | array of string | Integration profiles (defined by the app) the plugin may use: WS requests, events and REST calls. | max 8 items, items: `^[a-z_][a-z0-9_]{1,40}$` |
| `permissions.network` |  | object | PLANNED: https hosts the plugin may fetch from. Rejected until implemented. |  |
| `permissions.network.domains` | yes | array of object |  | max 8 items |

<!-- /generated -->
