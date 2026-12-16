import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { build as esbuild } from "esbuild";
import { validate as validateSchema } from "./schema.mjs";
import { satisfies } from "./semver.mjs";
import { tgz } from "./tar.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
export const CLI_VERSION = JSON.parse(fs.readFileSync(path.join(here, "../package.json"), "utf8")).version;
/** The runtime version plugins are checked against (SDK packages are released together). */
export const RUNTIME_VERSION = CLI_VERSION;

/** Shipped next to the CLI in a release (`schemas/`), or the repo's top-level `schemas/` in a checkout. */
function schemaFile(name) {
  for (const p of [path.join(here, "../schemas", name), path.join(here, "../../../schemas", name)]) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error(`schema ${name} not found`);
}
const readJSON = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
export const manifestSchema = () => readJSON(schemaFile("manifest.schema.json"));
export const profiles = () => readJSON(schemaFile("profiles.json")).profiles;

export const LIMITS = { maxBundleBytes: 262144, maxPackageBytes: 1048576, maxAssetBytes: 262144, maxFiles: 32 };

const EXTERNALS = ["react", "react/jsx-runtime", "@homatic/sdk"];

/** Bundles src/index.tsx → dist/plugin.bundle.js. React and the SDK come from the app's runtime, not the bundle. */
export async function build(dir) {
  dir = path.resolve(dir);
  const entry = ["src/index.tsx", "src/index.ts", "src/index.jsx"].map((f) => path.join(dir, f)).find((f) => fs.existsSync(f));
  if (!entry) throw new Error("no src/index.tsx");
  const r = await esbuild({
    stdin: {
      contents: `import Card from ${JSON.stringify("./" + path.relative(dir, entry).split(path.sep).join("/"))};\nglobalThis.__homatic.define(Card);\n`,
      resolveDir: dir, sourcefile: "homatic-entry.js", loader: "js",
    },
    absWorkingDir: dir,
    bundle: true,
    format: "iife",
    platform: "neutral",
    mainFields: ["module", "main"],
    target: "es2020",
    jsx: "automatic",
    minify: false,
    legalComments: "inline",
    charset: "utf8",
    define: { "process.env.NODE_ENV": '"production"' },
    write: false,
    logLevel: "silent",
    plugins: [{
      name: "homatic-externals",
      setup(b) {
        b.onResolve({ filter: /^@homatic\/sdk\/internal$/ }, () => ({ errors: [{ text: "@homatic/sdk/internal is not available to plugins" }] }));
        b.onResolve({ filter: /^(react|react\/jsx-runtime|@homatic\/sdk)$/ }, (a) => ({ path: a.path, namespace: "homatic-external" }));
        b.onResolve({ filter: /^react-dom|^react\// }, (a) => ({ errors: [{ text: `${a.path} is not available (no DOM)` }] }));
        b.onLoad({ filter: /.*/, namespace: "homatic-external" }, (a) => ({
          contents: `module.exports = globalThis.__homatic.modules[${JSON.stringify(a.path)}];`, loader: "js",
        }));
      },
    }],
  });
  const js = r.outputFiles[0].contents;
  fs.mkdirSync(path.join(dir, "dist"), { recursive: true });
  fs.writeFileSync(path.join(dir, "dist/plugin.bundle.js"), js);
  return { bytes: js.length, sha256: createHash("sha256").update(js).digest("hex") };
}

/**
 * Checks a plugin folder: manifest schema, sdk range, version = package.json version, permissions the app can't
 * grant yet, unknown/DEBUG-only integration profiles (with `prod`), package.json scripts and pinned dependencies,
 * bundle size. Returns {errors, warnings}.
 */
export function validate(dir, { prod = false } = {}) {
  dir = path.resolve(dir);
  const errors = [], warnings = [];
  const mPath = path.join(dir, "manifest.json");
  if (!fs.existsSync(mPath)) return { errors: ["manifest.json missing"], warnings };
  let m;
  try { m = readJSON(mPath); } catch (e) { return { errors: [`manifest.json: ${e.message}`], warnings }; }
  errors.push(...validateSchema(manifestSchema(), m).map((e) => `manifest.json ${e}`));
  if (errors.length) return { errors, warnings };

  try { if (!satisfies(RUNTIME_VERSION, m.sdk)) errors.push(`sdk "${m.sdk}" does not include the current runtime ${RUNTIME_VERSION}`); }
  catch (e) { errors.push(`sdk: ${e.message}`); }

  const perms = m.permissions ?? {};
  if (perms.network) errors.push("permissions.network is planned but not available yet; the registry rejects it");
  if (perms.entities?.related?.length) errors.push("permissions.entities.related is planned but not available yet");
  const known = profiles();
  for (const p of perms.integrations ?? []) {
    if (!known[p]) errors.push(`permissions.integrations: unknown profile "${p}" (see docs/permissions.md#integrations)`);
    else if (prod && known[p].debugOnly) errors.push(`permissions.integrations: "${p}" exists only in DEBUG builds and can't be published to prod`);
  }
  if ((perms.services ?? []).length === 0 && !perms.servicesFromConfig) warnings.push("no services: the card is read-only");

  const pkgPath = path.join(dir, "package.json");
  if (fs.existsSync(pkgPath)) {
    const pkg = readJSON(pkgPath);
    if (pkg.version !== m.version) errors.push(`package.json version ${pkg.version} ≠ manifest version ${m.version}`);
    for (const s of Object.keys(pkg.scripts ?? {})) {
      if (s !== "test") errors.push(`package.json: script "${s}" is not allowed (builds always use the pinned homatic build; only "test")`);
    }
    for (const field of ["dependencies", "devDependencies", "optionalDependencies"]) {
      for (const [name, spec] of Object.entries(pkg[field] ?? {})) {
        const exact = /^\d+\.\d+\.\d+$/.test(spec) || /^https:\/\/github\.com\/homatic-community\/homatic-sdk\/releases\/download\/v\d+\.\d+\.\d+\/[\w.-]+\.tgz$/.test(spec);
        if (!exact) errors.push(`package.json ${field}.${name}: "${spec}" must be an exact version (or an SDK release tarball URL)`);
      }
    }
  } else errors.push("package.json missing");

  const bundle = path.join(dir, "dist/plugin.bundle.js");
  if (fs.existsSync(bundle)) {
    const n = fs.statSync(bundle).size;
    if (n > LIMITS.maxBundleBytes) errors.push(`plugin.bundle.js is ${n} B, over the ${LIMITS.maxBundleBytes} B limit`);
  } else warnings.push("dist/plugin.bundle.js not built yet (run homatic build)");
  return { errors, warnings, manifest: m };
}

/** dist/<id>-<version>.tgz with manifest.json, plugin.bundle.js and assets/*; returns {file, sha256, size}. */
export function pack(dir) {
  dir = path.resolve(dir);
  const m = readJSON(path.join(dir, "manifest.json"));
  const files = [
    { name: "manifest.json", data: fs.readFileSync(path.join(dir, "manifest.json")) },
    { name: "plugin.bundle.js", data: fs.readFileSync(path.join(dir, "dist/plugin.bundle.js")) },
  ];
  const assets = path.join(dir, "assets");
  if (fs.existsSync(assets)) {
    for (const f of fs.readdirSync(assets).sort()) {
      const p = path.join(assets, f);
      const st = fs.lstatSync(p);
      if (!st.isFile()) throw new Error(`assets/${f}: only plain files are allowed`);
      if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(f)) throw new Error(`assets/${f}: name must be lowercase [a-z0-9._-]`);
      if (st.size > LIMITS.maxAssetBytes) throw new Error(`assets/${f}: over ${LIMITS.maxAssetBytes} B`);
      files.push({ name: `assets/${f}`, data: fs.readFileSync(p) });
    }
  }
  if (files.length > LIMITS.maxFiles) throw new Error(`more than ${LIMITS.maxFiles} files`);
  const gz = tgz(files);
  if (gz.length > LIMITS.maxPackageBytes) throw new Error(`package is ${gz.length} B, over ${LIMITS.maxPackageBytes} B`);
  const file = path.join(dir, "dist", `${m.id}-${m.version}.tgz`);
  fs.writeFileSync(file, gz);
  const sha256 = createHash("sha256").update(gz).digest("hex");
  fs.writeFileSync(file + ".sha256", `${sha256}  ${path.basename(file)}\n`);
  return { file, sha256, size: gz.length, id: m.id, version: m.version };
}

export { tgz, untgz } from "./tar.mjs";
export { satisfies } from "./semver.mjs";
export { validate as validateSchema } from "./schema.mjs";
