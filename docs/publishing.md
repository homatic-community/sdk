# Publishing

> **Status:** experimental · Available since: SDK 0.1

Plugins reach users only through the [plugins repository](https://github.com/homatic-community/plugins), which
builds, signs and publishes them. There is no other way to get code into the app: the app installs only
artifacts signed with Homatic's keys, and only for card types already on the user's dashboard.

```
PR → dev ──► CI (tests, validate, reproducible pack, permission diff)
              │ review + merge into dev
              ▼
dev ──► CI again ──► release: rebuild, compare sha ──► sign (staging key) ──► staging channel (Debug builds)
              │ maintainer merges dev → main
              ▼
main ──► promote (automatic): newest staging version per plugin whose tag is on main
              ▼
       same bytes ──► sign (prod key) ──► prod channel ──► users
```

Merging `dev` into `main` is the prod approval.

## 1. Prepare the pull request

Open it against `dev`.

- Bump `version` in **both** `manifest.json` and `package.json` (CI fails otherwise). Versions are immutable.
- Add a `CHANGELOG.md` entry.
- Keep `README.md` current: it becomes the public catalog page (`plugins.homatic.app/<id>/`) and must contain
  an example YAML config. It's rendered with a strict allow-list: headings, paragraphs, lists, code,
  emphasis, links. No HTML, images or scripts.
- Fill in the PR template: why each permission is needed. Requests for sensitive domains, `extra` entities or
  `servicesFromConfig` need a concrete reason.

Only files under `plugins/<id>/` may change in a plugin PR. Changes to the root `package.json`, `registry/`,
`.github/`, `keys/` or `templates/` need a maintainer (CODEOWNERS).

## 2. What CI checks

On every PR, without access to any secret:

| Check | Fails when |
| --- | --- |
| Tests | `vitest` fails (your tests run in their own job that can't upload anything) |
| `homatic validate --prod` | Schema, `sdk` range, reserved permissions (`network`, `related`), unknown or DEBUG-only integration profiles, scripts other than `test`, non-exact dependency versions, bundle size |
| Version bump | A changed plugin keeps its version, or the version doesn't increase |
| Reproducible pack | Packing twice gives different bytes |
| Secret scan | gitleaks finds something that looks like a key |
| Permission diff | (never fails) Posted as a PR comment: added/removed permissions and dependency changes |

Install scripts never run (`npm ci --ignore-scripts`), and plugins can't add build steps: CI always builds with
the pinned `homatic build`.

## 3. Review

A maintainer reviews the code, the permission diff and the README. The checklist:

- Every permission is used and justified; nothing broader than needed (prefer `configKeys` over `extra`).
- No obfuscated or minified source, no bundled copies of large libraries without reason.
- No attempt to reach outside the sandbox (probing globals, `Function` tricks, timing attacks on the bridge).
- No unbounded memory or CPU use (watchdog, memory).
- Text the user sees is honest: no fake system UI, no prompts for passwords or codes.
- The card handles missing config, `unavailable` entities and rejected calls.
- License is compatible (MIT/Apache-2.0/BSD/ISC preferred), and ported code keeps its notices.

## 4. Release (automatic, to staging)

When a push to `dev` passes CI, the **release** workflow:

1. Rebuilds every plugin from that commit on a fresh runner, without caches.
2. Compares each `.tgz` sha256 with the one CI recorded for the same commit. Any mismatch stops the release:
   two independent builds must agree.
3. Signs new versions with the **staging** key (GitHub environment `plugin-signing-staging`), adds them to
   the staging index (signature, sequence + 1, 7-day expiry, revocations merged), and verifies the result
   the way the app does.
4. Uploads through the registry Worker with the staging token: `registry/staging/plugins/<id>/<version>/plugin.tgz(.sig)`
   (write-once), then `registry/staging/index.json(.sig)`.
5. Tags `<id>@<version>` and creates a GitHub Release.

Debug builds of the app use staging by default (Profile → Community extensions → Debug → Registry).

## 5. Promote to prod (automatic after merging to `main`)

When a maintainer merges `dev` into `main`, **promote** runs by itself. For each plugin it takes the newest
staging version whose tag is on `main`, if that is newer than what prod has (versions in between are skipped;
never a downgrade). For each one it rebuilds the tag under prod rules, downloads the staging artifact, verifies it
against the staging index and requires identical bytes. Then it signs those **same bytes** with the prod key,
updates the prod index and catalog page, and uploads to `registry/prod/`. Prod builds of the app only trust the
prod key. A maintainer can also run promote by hand (`id`, `version`) to retry or pick a version.

## 6. Updates

Publish a higher version the same way. Users get it automatically if its permissions are a subset of what they
granted; otherwise the app asks them ([permissions.md](permissions.md#updates-and-re-consent)). Users can't be
moved to a lower version unless the higher one is revoked.

## 7. Revocation

If a published version is harmful or broken, a maintainer runs **revoke** (`id`, `version` or `*`, `reason`,
channel) and adds the same entry to `registry/revocations.json` in a PR. The signed index then lists it as
revoked. Apps stop the plugin on their next index refresh (at least every 6 hours while the app is used) and
show "Removed by Homatic: <reason>". Revocations are never removed from the index, and apps remember them
even if a later index is missing.

## Removing your plugin

Open a PR that deletes `plugins/<id>/` and asks for revocation of all versions (`<id>@*`) if users should
stop using it, or just stop publishing if existing versions may keep working.
