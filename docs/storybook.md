# Storybook

> **Status:** experimental · Available since: SDK 0.1.3

`homatic storybook` shows your card in a browser, in the named scenarios of your plugin's `stories.tsx`. It uses
the same renderer and mock Home Assistant as [`@homatic/testing`](testing.md), and draws the primitives the way the
app does: its type styles, colour tokens and card chrome, in light and dark.

```sh
npx homatic storybook --plugins plugins          # http://localhost:6006, rebuilds when a file changes
npx homatic storybook --plugins plugins --out site/storybook   # static site: index.html, storybook.js, storybook.css
```

| Flag | Meaning |
| --- | --- |
| `--plugins <dir>` | Folder of plugins (each with `manifest.json` and `src/index.tsx`); default `plugins` |
| `--port <n>` | Port to serve on; default 6006 |
| `--out <dir>` | Write a static site instead of serving |
| `--only <id,id>` | Only these plugins |

## stories.tsx

Next to `manifest.json`. The default export is a list of stories: a `name`, any [`render` option](testing.md#rendercomponent-options)
(`config`, `entities`, `integrations`, `storage`, `locale`, `serviceError`, …) and an optional `play` that interacts
with the card to reach a state.

```tsx
import { defineStories } from "@homatic/testing";

const config = { type: "custom:my-card", entity: "light.desk" };

export default defineStories([
  { name: "On", config, entities: { "light.desk": "on" } },
  { name: "Unavailable", config, entities: { "light.desk": "unavailable" } },
  { name: "Service error", config, entities: { "light.desk": "off" }, serviceError: "EFAILED",
    play: async (r) => { await r.toggle(r.find("Toggle"), true); } },
]);
```

Your manifest is applied, so permissions are enforced like in the app. Share fixtures with your tests (for example
`test/fixtures.ts`). `stories.tsx` isn't part of the published package.

Write a story for every config option your README documents and every error state (unavailable entities, a
missing integration, a failed call). A test can render all of them, so they keep working:

```tsx
import { renderStory } from "@homatic/testing";
import stories from "../stories.tsx";
for (const s of stories) it(s.name, async () => { await renderStory(Card, s, { manifest }); });
```

## The page

- **Sidebar:** plugins and their stories; the URL hash (`#<plugin>/<story>`) links to one.
- **Toolbar:** Light/Dark, language (the story's own, `en` or `hu`), width 390 or 600 pt, Replay. A story's own
  `theme` and `layout.width` win over Light/Dark and the width; the frame grows to fit a wider card.
- **Card:** buttons and toggles work: they call the card's callbacks, and the card re-renders on every commit.
- **Log:** the service calls and bridge requests (`ws`, `rest`, `subscribe`, `storage.set`) the card made. A
  rejected call the card doesn't catch shows as the app's error toast.
- A schema violation or a thrown error shows the app's error card with the message.

## What it doesn't show

It's a close drawing, not the app: SF Symbols are Material Design Icons here, Liquid Glass is a flat card, and
Dynamic Type sizes are the default ones. Icons are bundled only if their `mdi:` name appears literally in your
sources, stories or fixtures; others show a placeholder. Check the real look in the app on the staging channel.
