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

## Not available yet

`useHistory`, `useStatistics`, `useRelatedEntity`, `useLocalization`, `useNavigation`: **planned**.
