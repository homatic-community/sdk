# Homatic SDK

Write Home Assistant dashboard cards for the [Homatic](https://homatic.app) iOS app in React and TypeScript.
Your card runs in a sandbox inside the app and renders **native** SwiftUI views; it never sees a token, the
network or the file system, only what its manifest asks for and the user approved.

> **Status: experimental (SDK 0.1).** The plugin API, manifest format and permissions will change before 1.0.
> Every docs page says what is `stable`, `experimental` or `planned`. Breaking changes are listed in
> [CHANGELOG.md](CHANGELOG.md).

## Quick start

Plugins live in the [plugins repository](https://github.com/homatic-community/plugins). You don't need this
repo to write one.

```sh
git clone https://github.com/homatic-community/plugins && cd plugins
npm ci
npm run new my-card -- --name "My Card" --author "Your Name"
npx vitest run plugins/my-card                  # tests against a mock Home Assistant
npx homatic build plugins/my-card               # → plugins/my-card/dist/plugin.bundle.js
npx homatic validate plugins/my-card            # manifest, permissions, size
```

A card is a React component:

```tsx
import { HStack, Icon, Text, Toggle, useConfig, useEntity, useService } from "@homatic/sdk";

export default function MyCard() {
  const { entity } = useConfig<{ entity: string }>();
  const light = useEntity(entity);
  const call = useService();
  return (
    <HStack spacing={8}>
      <Icon name="mdi:lightbulb" color={light.state === "on" ? "on" : "off"} />
      <Text>{String(light.attributes.friendly_name ?? entity)}</Text>
      <Toggle value={light.state === "on"} onChange={() => call("light", "toggle", { entity_id: entity })} />
    </HStack>
  );
}
```

…plus a `manifest.json` that declares the Lovelace card type it renders and what it may touch:

```json
{
  "id": "my-card", "name": "My Card", "version": "1.0.0",
  "description": "A light with a switch.", "author": { "name": "Your Name" }, "license": "MIT",
  "source": "https://github.com/homatic-community/plugins/tree/main/plugins/my-card",
  "cardTypes": ["custom:my-card"], "sdk": "^0.1.0",
  "permissions": { "entities": { "fromConfig": true, "configKeys": ["entity"] }, "services": ["light.toggle"] }
}
```

Then open a pull request. See [Publishing](docs/publishing.md).

## Documentation

| Page | What it covers |
| --- | --- |
| [Concepts](docs/concepts.md) | How a plugin runs: sandbox, roots, native rendering, what's possible and what isn't |
| [Getting started](docs/getting-started.md) | From template to a card on your phone |
| [Manifest](docs/manifest.md) | Every `manifest.json` field |
| [Permissions](docs/permissions.md) | Entities, services, storage, integrations, network, and what users see |
| [Primitives](docs/primitives.md) | The native components you can render, with props |
| [Hooks](docs/hooks.md) | `useConfig`, `useEntity`, `useService`, `useStorage`, `useRequest`, … |
| [Styling and theme](docs/styling-and-theme.md) | Spacing, colour tokens, light/dark |
| [Limits](docs/limits.md) | Sizes, rates, the watchdog |
| [Testing](docs/testing.md) | `@homatic/testing` and mock Home Assistant |
| [Storybook](docs/storybook.md) | Your card's scenarios in a browser, light/dark, English/Hungarian |
| [Publishing](docs/publishing.md) | PR, review, CI, signing, staging → prod, updates, revocation |
| [Security model](docs/security-model.md) | Threat model, signing format, what the app enforces |
| [Versioning](docs/versioning.md) | Protocol and SDK versions, compatibility, deprecations |

## This repository

| Package | Purpose |
| --- | --- |
| `@homatic/sdk` | Primitives and hooks plugins import |
| `@homatic/renderer` | React reconciler that turns a component tree into protocol ops |
| `@homatic/runtime` | The prelude the app embeds (`homatic-runtime.js`): React, renderer, SDK, polyfills |
| `@homatic/testing` | Render a card against a mock Home Assistant in tests |
| `@homatic/storybook` | A web page with every plugin's cards in named scenarios (`homatic storybook`) |
| `@homatic/cli` | `homatic build`, `validate`, `pack`, `storybook` |

```sh
npm ci
npm test            # vitest
npm run typecheck
npm run lint
npm run build       # packages/runtime/dist + dist/*.schema.json
npm run repro       # builds twice, fails unless byte-identical
npm run docs:gen    # regenerates the reference sections of docs/
```

Releases are automatic: bump the version in every `package.json` (with a `CHANGELOG.md` section) and merge to
`main`. When CI passes, GitHub Actions tags `vX.Y.Z` and attaches the package tarballs, `homatic-runtime.js` and
the schemas to a GitHub Release, then opens a PR on `homatic-community/plugins` (base `dev`) switching it to the
new release (needs the `PLUGINS_PR_TOKEN` secret in the `plugins-pr` environment). Nothing is published to npm yet.

MIT licensed.
