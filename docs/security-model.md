# Security model

> **Status:** experimental · Available since: SDK 0.1 · Last reviewed: 2026-12-16

Plugins are code written by third parties that runs inside an app holding a Home Assistant admin token.
Everything below exists so that a plugin can do **only** what its manifest says and the user approved, and so
that only reviewed, signed code ever runs.

## Threat model

| Actor | Wants to | Main mitigations |
| --- | --- | --- |
| Malicious plugin author | Steal the token, control devices beyond the card, read other data, phish | Sandbox, default-deny capabilities enforced in Swift, review, consent, revocation |
| Compromised dependency | Inject code into a plugin or the runtime | Exact versions + lockfiles, `--ignore-scripts`, no custom build steps, reproducible builds, lockfile review |
| Compromised CI / build | Sign malicious bytes | Two independent builds must agree, signing in separate protected jobs, CODEOWNERS on workflows |
| Compromised R2 / CDN | Serve malicious or old artifacts | Ed25519 signatures checked before extraction, signed index with sequence (no rollback) and expiry |
| Network attacker | Tamper, replay, block updates | HTTPS + signatures; replay → sequence; blocked index → expiry banner; revocations remembered |
| Malicious dashboard editor | Grant a plugin access via card config | Only declared config keys count; sensitive domains need the manifest; consent lists resolved entities |

## Sandbox

- Each plugin runs in its own JavaScriptCore context (no JIT) on a shared background thread. The only
  native object is `__host` (`commit`, `request`, `setTimeout`, `clearTimeout`, `log`). It is frozen before
  plugin code runs, every argument is type- and size-checked in Swift, and errors carry only codes.
- No DOM, network, file system, timers beyond `__host`, or Objective-C bridging.
- Each request names its card (root). The app checks the root belongs to the calling plugin and applies
  **that card's** allowed entities and services.
- Rendering: every op is validated against the primitive schema with node, depth, prop and batch limits.
  Output is clipped to the card; no primitive can open URLs, present UI or navigate. Text is plain (no
  markdown), length-capped, with control and bidi-override characters removed.
- Watchdog: a JS task over 250 ms disables the plugin and abandons its thread; three times in a session turns
  all plugins off until restart. Memory: idle contexts are dropped on memory warnings (per-plugin budget
  planned; see limits).

## Capabilities

Enforced in Swift on every request ([permissions.md](permissions.md)): entities only from declared config keys
(sensitive domains opt-in), services from an explicit list with entity targets only (no area/device/label/floor,
no templates), a permanent deny-list (`homeassistant.*`, `hassio.*`, `shell_command.*`, `rest_command.*`,
`pyscript.*`, `recorder.*`, `system_log.*`), integration profiles defined in the app with allow-list validators
and response filters, REST only to the connected HA origin with exact paths and redirects refused, and the
token never visible to JS.

## Signing format

Single source of truth: `registry/lib.mjs` in the plugins repo; mirrored by the app's `PluginSignature.swift`;
pinned by `test-vectors/` (both sides run them).

- **Canonical JSON:** object keys sorted by UTF-16 code units, no whitespace, strings as `JSON.stringify`
  writes them, safe integers only (no floats), no `undefined`.
- **Key id (`kid`):** `"<channel>-"` + first 12 hex digits of sha256 of the raw 32-byte Ed25519 public key.
- **Artifact signature:** Ed25519 over `canonical({id, kid, sha256, size, version})`, where `sha256` is the
  lowercase hex digest of the `.tgz`.
- **Index:** `index.json` is written canonically and signed as bytes. It carries `channel`, `format`, `issued`,
  `expires` (7 days), a monotonic `sequence`, `plugins` (all versions with permissions, card types, sha256,
  size, kid, signature) and `revoked`.
- **`.sig` files:** `canonical({kid, sig})` with the 64-byte signature in base64.

## What the app checks before running a plugin

1. Index signature from a pinned key for this channel (Release builds trust only prod keys; staging and test
   keys exist only in Debug builds), channel matches, not expired, `sequence` not lower than seen before.
2. Revocations from every index ever seen are kept.
3. Artifact: size limit, sha256 and signature match the index entry, **before** extraction.
4. Archive: total and per-file size limits, file count, only regular files named `manifest.json`,
   `plugin.bundle.js`, `assets/*`; no links, devices, absolute paths, `..`, pax/GNU headers, duplicates,
   non-NFC or control/bidi characters.
5. Manifest identical to the index entry (id, version, permissions, card types); `sdk` range fits the
   runtime.
6. The bundle's sha256 is re-checked every time the plugin starts.
7. Never a lower version than installed, unless the installed one is revoked.

The runtime prelude itself (`homatic-runtime.js`) is embedded in the app and pinned by sha256 in the app
repository (`runtime.lock.json`), not trusted from the release that ships it.

## Data at rest

Installed plugins, granted permissions and storage are kept **per Home Assistant server**; consent doesn't
carry over to another server. Cached card trees (they contain entity states) use iOS data protection and are
deleted on sign-out, server switch and plugin removal. Plugin bundles are excluded from backups.

## Build and release pipeline

- PR jobs have no secrets and read-only tokens; plugin tests run in a job that can't upload artifacts.
- No `pull_request_target`; the permission-diff comment is posted by a separate `workflow_run` job that never
  checks out PR code and escapes everything it prints.
- Workflows declare `permissions: {}` and grant per job; actions are pinned by commit SHA; checkouts don't
  persist credentials; release workflows use no caches.
- Signing keys live in GitHub environments: the staging key only on `dev`, the prod key only on `main` with a
  required reviewer. Uploads use per-channel tokens of the registry Worker, scoped the same way. The sign job
  prints the exact bytes it signs.
- `main` can't be force-pushed or deleted; tags are protected; releases are immutable; gitleaks runs on every
  push.

## Known limits

- JavaScriptCore can't preempt a runaway allocation or measure one context's memory.
- Prod signing keys are held as GitHub environment secrets until KMS/offline signing (planned, with an offline
  root key that signs the list of online keys).
- During the preview, one maintainer both reviews and approves prod signing.
- Revocation reaches a device at its next index refresh; a device that stays offline keeps running an
  installed plugin until then.

## Reporting a vulnerability

Use GitHub's private vulnerability reporting on the affected repository (Security → Report a vulnerability); don't open a public issue. Include the plugin id and version, or the SDK version.
