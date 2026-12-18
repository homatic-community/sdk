# Versioning and compatibility

> **Status:** experimental · Available since: SDK 0.1

Three version numbers matter:

| Version | Where | Changes when |
| --- | --- | --- |
| **Protocol** (`1`) | ops between renderer and app; `runtime.manifest.json` `protocol` | The op format changes incompatibly. The app refuses a runtime with another protocol. |
| **SDK / runtime** (`0.1.0`) | all `@homatic/*` packages, `homatic-runtime.js` | Every release. Packages are released together with one version. |
| **Plugin** (`1.0.0`) | your `manifest.json` + `package.json` | Every published change of your plugin. |

## How compatibility works

- The app embeds one runtime version (its `homatic-runtime.js`, pinned by sha256 in the app).
- Your manifest's `sdk` range (e.g. `^0.1.0`) must include the app's runtime version. The app never offers a
  version whose range doesn't; if none fits, the card shows as **incompatible**.
- Your bundle doesn't contain React or the SDK, so a runtime update reaches every plugin without re-publishing,
  as long as the range allows it.

## Semver rules for the SDK

- **0.x (now):** a minor bump (`0.1 → 0.2`) may break plugins; a patch never does. Use `^0.2.0`, which in
  semver means `>=0.2.0 <0.3.0`.
- **1.0 and later:** breaking changes only in a major version, after at least one minor release that marks the
  old API deprecated (a warning from `homatic validate` and in the changelog).
- New primitives, props, hooks and profiles are minor (additive).

Every docs page has a status:

- `stable`: won't break within the major version.
- `experimental`: may change in a minor release (0.x: anything is experimental until 1.0).
- `planned`: designed but not available; using it fails validation.

## Manifest format

The manifest is versioned with the SDK. A field may be added in a minor release; removing or changing one is a
breaking change with a deprecation period, as above.

## Integration profiles

Profiles have their own `version`. Widening one (more messages, fields or events) is an app release and
triggers re-consent for plugins using it. Narrowing one is a breaking change for those plugins.
