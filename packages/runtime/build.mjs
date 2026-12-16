// Builds dist/homatic-runtime.js (the prelude the app embeds) and dist/runtime.manifest.json {version, protocol, sha256, size}.
// Deterministic: same sources + lockfile → same bytes (checked in CI by building twice).
import { build } from "esbuild";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "dist");
fs.mkdirSync(out, { recursive: true });
const version = JSON.parse(fs.readFileSync(path.join(here, "package.json"), "utf8")).version;

const r = await build({
  entryPoints: [path.join(here, "src/index.ts")],
  absWorkingDir: path.join(here, "../.."),
  bundle: true,
  format: "iife",
  platform: "neutral",
  mainFields: ["module", "main"],
  conditions: ["production", "default"],
  target: "es2020",
  minify: true,
  legalComments: "none",
  charset: "utf8",
  define: { "process.env.NODE_ENV": '"production"' },
  write: false,
  logLevel: "warning",
});
const js = r.outputFiles[0].contents;
fs.writeFileSync(path.join(out, "homatic-runtime.js"), js);
const sha256 = createHash("sha256").update(js).digest("hex");
const manifest = { name: "homatic-runtime", version, protocol: 1, sha256, size: js.length };
fs.writeFileSync(path.join(out, "runtime.manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`homatic-runtime.js ${js.length} B sha256 ${sha256}`);
