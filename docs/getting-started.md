# Getting started

> **Status:** experimental · Available since: SDK 0.1

You need Node 24 (`.nvmrc`) and git. You don't need a Mac or the app to write and test a plugin.

## 1. Create a plugin

```sh
git clone https://github.com/homatic-community/plugins && cd plugins
npm ci
npm run new my-card -- --name "My Card" --author "Your Name"
```

This copies `templates/plugin/` to `plugins/my-card/`:

```
plugins/my-card/
  manifest.json      id, card types, permissions (see manifest.md)
  package.json       version (= manifest version), only a "test" script, exact dependency versions
  src/index.tsx      the card component (default export)
  test/card.test.tsx tests against a mock Home Assistant
  README.md          shown on the public catalog page and in review; include an example YAML config
  CHANGELOG.md
```

## 2. Write the card

Read the card config with `useConfig()`, entity state with `useEntity()`, and act with `useService()`.
Render only [primitives](primitives.md). Everything the card touches must be declared in
[`manifest.json` permissions](permissions.md); anything else is denied (`EDENIED`) or reads as
`unavailable`.

Pick the card type name carefully: if you port an existing Lovelace card, use **its** type string (for example
`custom:mushroom-light-card`) so the user's existing YAML works unchanged. New cards use `custom:<your-id>`.

## 3. Test

```sh
npx vitest run plugins/my-card
```

See [testing.md](testing.md). Cover every config option in your README with a test.

To see the card, add a `stories.tsx` and open the storybook ([storybook.md](storybook.md)):

```sh
npm run storybook   # http://localhost:6006
```

## 4. Build and validate

```sh
npx homatic build plugins/my-card      # dist/plugin.bundle.js
npx homatic validate plugins/my-card   # schema, sdk range, permissions, size, package.json rules
```

`validate` is exactly what CI runs. You can't add build scripts: CI always builds with the pinned
`homatic build`.

## 5. Try it in the app

Debug builds of the app can install from the **staging** channel (Profile → Community extensions → Channel).
Once your PR is merged, CI publishes it to staging automatically; add your card type to a dashboard, open it,
and the consent sheet offers your plugin. Prod publishing is a separate, reviewed step
([publishing.md](publishing.md)).

## 6. Open a pull request

Bump the version in both `manifest.json` and `package.json`, add a CHANGELOG entry, and explain every
permission in the PR template. CI posts a permission diff on the PR.
