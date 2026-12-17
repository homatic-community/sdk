# Changelog

All SDK packages share one version. While the SDK is 0.x, a minor bump (0.1 → 0.2) may break plugins; see
[docs/versioning.md](docs/versioning.md). Each entry lists **Breaking**, **Added**, **Fixed** and the protocol
version.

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
