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
| `integrations` | `profile → { ws?(message), rest?(method, path, body) }` fake integrations |
| `serviceError` | Make every service call fail with `EFAILED` or `EDENIED` |
| `locale` | `{ language, uses24h }` for `useLocale` |
| `onCommit` | Called after every accepted commit, and with the error when one is rejected |

## Result

| Member | Use |
| --- | --- |
| `find(type, predicate?)`, `findAll(type)` | Nodes by primitive type |
| `getByText(text)` | The node whose text is `text` (else the first containing it) |
| `text(node?)`, `toString()` | Text content; a readable tree dump |
| `press(node)`, `toggle(node, value)` | Interact like a user |
| `setEntity(id, e)`, `emit(profile, eventType, data)` | Push state and events |
| `settle()` | Let pending promises and effects run |
| `calls`, `requests` | Service calls and all bridge requests made |
| `storage`, `subscriptions()`, `callbackCount()`, `unmount()` | Inspect lifecycle and leaks |

Every op is checked against the primitive schema (unknown primitives and props, values out of range, text
outside `Text`/`Button`, too many nodes), so a test fails with a `SchemaError` where the app would show the error
state.

## Stories

`stories.tsx` holds named scenarios of your card: render options plus an optional `play` that interacts to reach a
state. The [storybook](storybook.md) shows them; `renderStory(Card, story, { manifest })` renders one in a test, so
CI can check that every story still renders.

## What the mock doesn't check

The mock enforces services, storage and integration names, but **not** the per-card entity set from
`configKeys`, sensitive domains, or target rules. `homatic validate` and the app do. Test with the same config
keys your manifest declares, and look at the app on the staging channel before asking for prod.

## Tips

- Test every config option your README documents, plus missing/invalid config.
- Test `unavailable` entities and rejected service calls.
- After `unmount()`, `subscriptions()` and `callbackCount()` should be 0.
