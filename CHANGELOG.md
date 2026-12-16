# Changelog

All SDK packages share one version. While the SDK is 0.x, a minor bump (0.1 → 0.2) may break plugins; see
[docs/versioning.md](docs/versioning.md). Each entry lists **Breaking**, **Added**, **Fixed** and the protocol
version.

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
