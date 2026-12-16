#!/usr/bin/env node
// homatic build [dir] | validate [dir] [--prod] [--json] | pack [dir]
import { build, validate, pack, CLI_VERSION } from "../src/index.mjs";

const [cmd, ...rest] = process.argv.slice(2);
const flags = new Set(rest.filter((a) => a.startsWith("--")));
const dir = rest.find((a) => !a.startsWith("--")) ?? ".";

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
    case "--version": case "version":
      console.log(CLI_VERSION);
      break;
    default:
      console.error("usage: homatic build|validate|pack [dir] [--prod] [--json]");
      process.exit(2);
  }
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exit(1);
}
