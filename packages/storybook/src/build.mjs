// homatic storybook: bundles every plugin's card (src/index.tsx) and stories (stories.tsx) with the storybook web
// app, then serves it with rebuild-on-change, or writes a static site (index.html, storybook.js, storybook.css).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { context, build as esbuild } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const web = path.join(here, "web");

/** Plugin folders under `dir` (with a manifest.json), sorted by id; `only` limits them to those ids. */
export function findPlugins(dir, only) {
  dir = path.resolve(dir);
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(dir, e.name, "manifest.json")))
    .map((e) => {
      const root = path.join(dir, e.name);
      const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
      const pick = (names) => names.map((f) => path.join(root, f)).find((f) => fs.existsSync(f));
      return { id: manifest.id ?? e.name, root, entry: pick(["src/index.tsx", "src/index.ts", "src/index.jsx"]), stories: pick(["stories.tsx", "stories.ts", "stories.jsx"]) };
    })
    .filter((p) => p.entry && (!only || only.includes(p.id)))
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** `mdi:*` names written in the plugins' sources, stories and fixtures → path data from @mdi/js. */
export function iconPaths(plugins) {
  const mdi = require("@mdi/js");
  const names = new Set(["mdi:help-circle-outline"]);
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name === "dist" || e.name.startsWith(".")) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(tsx?|jsx?|json)$/.test(e.name)) for (const m of fs.readFileSync(p, "utf8").matchAll(/mdi:[a-z0-9-]+/g)) names.add(m[0]);
    }
  };
  plugins.forEach((p) => walk(p.root));
  // The SDK's own helpers (`entityIcon`) name icons too, battery levels in 10 % steps.
  try { walk(path.dirname(require.resolve("@homatic/sdk"))); } catch { /* not resolvable from here */ }
  for (let i = 10; i <= 90; i += 10) names.add(`mdi:battery-${i}`).add(`mdi:battery-charging-${i}`);
  names.add("mdi:battery-charging-100");
  const out = {};
  for (const n of [...names].sort()) {
    if (!/^mdi:[a-z0-9]+(-[a-z0-9]+)*$/.test(n)) continue; // a prefix like `mdi:battery-${level}`
    const key = "mdi" + n.slice(4).split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join("");
    if (mdi[key]) out[n] = mdi[key];
  }
  return out;
}

const SHARED = /^(react|react\/jsx-runtime|react\/jsx-dev-runtime|react-reconciler|react-reconciler\/constants\.js|scheduler|@homatic\/sdk|@homatic\/sdk\/internal|@homatic\/testing|@homatic\/renderer)$/;

function entrySource(plugins, live) {
  const lines = [`import { start } from ${JSON.stringify(path.join(web, "app.ts"))};`, `import icons from "homatic:icons";`];
  plugins.forEach((p, i) => {
    lines.push(`import C${i} from ${JSON.stringify(p.entry)};`);
    lines.push(`import M${i} from ${JSON.stringify(path.join(p.root, "manifest.json"))};`);
    lines.push(p.stories ? `import S${i} from ${JSON.stringify(p.stories)};` : `const S${i} = [];`);
  });
  lines.push(`start([${plugins.map((p, i) => `{ id: ${JSON.stringify(p.id)}, manifest: M${i}, Component: C${i}, stories: S${i} }`).join(", ")}], icons);`);
  if (live) lines.push(`new EventSource("/esbuild").addEventListener("change", () => location.reload());`);
  return lines.join("\n");
}

function options(plugins, outdir, { live = false } = {}) {
  return {
    stdin: { contents: entrySource(plugins, live), resolveDir: here, sourcefile: "homatic-storybook-entry.js", loader: "ts" },
    bundle: true,
    outfile: path.join(outdir, "storybook.js"),
    format: "iife",
    platform: "browser",
    target: "es2022",
    jsx: "automatic",
    minify: !live,
    sourcemap: live ? "inline" : false,
    legalComments: "none",
    charset: "utf8",
    define: { "process.env.NODE_ENV": live ? '"development"' : '"production"' },
    logLevel: "silent",
    plugins: [{
      name: "homatic-storybook",
      setup(b) {
        // One React and one SDK for the plugins and the mock host, wherever the plugins' node_modules are.
        b.onResolve({ filter: SHARED }, (a) => ({ path: require.resolve(a.path) }));
        b.onResolve({ filter: /^homatic:icons$/ }, () => ({ path: "icons", namespace: "homatic" }));
        b.onLoad({ filter: /.*/, namespace: "homatic" }, () => ({ contents: JSON.stringify(iconPaths(plugins)), loader: "json" }));
      },
    }],
  };
}

function writeShell(outdir) {
  fs.mkdirSync(outdir, { recursive: true });
  fs.copyFileSync(path.join(web, "storybook.css"), path.join(outdir, "storybook.css"));
  fs.writeFileSync(path.join(outdir, "index.html"), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Homatic storybook</title>
<link rel="stylesheet" href="storybook.css">
<script defer src="storybook.js"></script>
</head>
<body></body>
</html>
`);
}

/** Writes the static site to `out`. Returns the plugins and their story counts. */
export async function buildStorybook({ plugins: dir = "plugins", out, only } = {}) {
  const plugins = findPlugins(dir, only);
  if (!plugins.length) throw new Error(`no plugins in ${path.resolve(dir)}`);
  const outdir = path.resolve(out);
  writeShell(outdir);
  const r = await esbuild(options(plugins, outdir));
  if (r.errors.length) throw new Error(r.errors.map((e) => e.text).join("\n"));
  return { outdir, plugins: plugins.map((p) => ({ id: p.id, stories: Boolean(p.stories) })) };
}

/** Serves on `port`, rebuilding (and reloading the page) when a plugin file changes. */
export async function serveStorybook({ plugins: dir = "plugins", port = 6006, only } = {}) {
  const plugins = findPlugins(dir, only);
  if (!plugins.length) throw new Error(`no plugins in ${path.resolve(dir)}`);
  const outdir = fs.mkdtempSync(path.join(os.tmpdir(), "homatic-storybook-"));
  writeShell(outdir);
  const ctx = await context({ ...options(plugins, outdir, { live: true }), logLevel: "info" });
  await ctx.watch();
  const s = await ctx.serve({ servedir: outdir, port, host: "127.0.0.1" });
  return { url: `http://localhost:${s.port}/`, plugins: plugins.map((p) => ({ id: p.id, stories: Boolean(p.stories) })), stop: () => ctx.dispose() };
}
