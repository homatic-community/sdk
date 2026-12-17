#!/usr/bin/env node
// homatic build [dir] | validate [dir] [--prod] [--json] | pack [dir]
//         storybook [--plugins <dir>] [--port 6006] [--out <dir>] [--only <id,id>]
import { build, validate, pack, CLI_VERSION } from "../src/index.mjs";

const [cmd, ...rest] = process.argv.slice(2);
const VALUE_FLAGS = new Set(["--plugins", "--port", "--out", "--only"]);
const values = {};
const positional = [];
const flags = new Set();
for (let i = 0; i < rest.length; i++) {
  if (VALUE_FLAGS.has(rest[i])) values[rest[i]] = rest[++i];
  else if (rest[i].startsWith("--")) flags.add(rest[i]);
  else positional.push(rest[i]);
}
const dir = positional[0] ?? ".";

try {
  switch (cmd) {
    case "build": {
      const r = await build(dir);
      console.log(`plugin.bundle.js ${r.bytes} B sha256 ${r.sha256}`);
      break;
    }
    case "validate": {
      const r = validate(dir, { prod: flags.has("--prod") });
      if (flags.has("--json")) console.log(JSON.stringify({ errors: r.errors, warnings: r.warnings }));
      else {
        r.warnings.forEach((w) => console.warn(`warning: ${w}`));
        r.errors.forEach((e) => console.error(`error: ${e}`));
        if (!r.errors.length) console.log("ok");
      }
      process.exit(r.errors.length ? 1 : 0);
    }
    case "pack": {
      const r = pack(dir);
      console.log(`${r.file}\nsha256 ${r.sha256}\nsize ${r.size}`);
      break;
    }
    case "storybook": {
      // Loaded on demand: build/validate/pack don't need the web bundle's dependencies.
      const { buildStorybook, serveStorybook } = await import("@homatic/storybook");
      const opts = { plugins: values["--plugins"] ?? "plugins", only: values["--only"]?.split(",").filter(Boolean) };
      const report = (plugins) => {
        const missing = plugins.filter((p) => !p.stories).map((p) => p.id);
        if (missing.length) console.warn(`warning: no stories.tsx in ${missing.join(", ")}`);
      };
      if (values["--out"]) {
        const r = await buildStorybook({ ...opts, out: values["--out"] });
        report(r.plugins);
        console.log(`storybook: ${r.plugins.length} plugin(s) → ${r.outdir}`);
      } else {
        const r = await serveStorybook({ ...opts, port: Number(values["--port"] ?? 6006) });
        report(r.plugins);
        console.log(`storybook: ${r.url} (rebuilds on change, Ctrl-C to stop)`);
      }
      break;
    }
    case "--version": case "version":
      console.log(CLI_VERSION);
      break;
    default:
      console.error("usage: homatic build|validate|pack [dir] [--prod] [--json]\n       homatic storybook [--plugins <dir>] [--port 6006] [--out <dir>] [--only <id,id>]");
      process.exit(2);
  }
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exit(1);
}
