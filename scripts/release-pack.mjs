// npm run release:pack [-- --out release]: the files of a GitHub Release, after `npm run build`.
//   homatic-<pkg>-<version>.tgz   one npm tarball per package (installable by URL)
//   homatic-runtime.js            the prelude the app embeds (its sha256 gets pinned in ios-app runtime.lock.json)
//   runtime.manifest.json, primitives.schema.json, manifest.schema.json, profiles.json
//   SHA256SUMS                    sha256 of everything above
// Fails unless every package version equals the root version (the SDK is released in lockstep).
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const out = path.resolve(root, args.includes("--out") ? args[args.indexOf("--out") + 1] : "release");
const rootPkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const version = rootPkg.version;

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

for (const ws of rootPkg.workspaces) {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, ws, "package.json"), "utf8"));
  if (pkg.version !== version) throw new Error(`${pkg.name} is ${pkg.version}, root is ${version}`);
  // The CLI validates manifests offline: ship the schemas inside its tarball.
  if (pkg.name === "@homatic/cli") {
    fs.rmSync(path.join(root, ws, "schemas"), { recursive: true, force: true });
    fs.cpSync(path.join(root, "schemas"), path.join(root, ws, "schemas"), { recursive: true });
  }
  const name = execFileSync("npm", ["pack", "--silent", "--pack-destination", out], { cwd: path.join(root, ws), encoding: "utf8" }).trim().split("\n").pop();
  console.log(`packed ${name}`);
}

const runtimeDist = path.join(root, "packages/runtime/dist");
for (const f of ["homatic-runtime.js", "runtime.manifest.json"]) fs.copyFileSync(path.join(runtimeDist, f), path.join(out, f));
for (const f of ["primitives.schema.json", "manifest.schema.json", "profiles.json"]) fs.copyFileSync(path.join(root, "dist", f), path.join(out, f));

const runtime = JSON.parse(fs.readFileSync(path.join(out, "runtime.manifest.json"), "utf8"));
if (runtime.version !== version) throw new Error(`runtime.manifest.json says ${runtime.version}, root is ${version}`);

const files = fs.readdirSync(out).filter((f) => f !== "SHA256SUMS").sort();
const sums = files.map((f) => `${createHash("sha256").update(fs.readFileSync(path.join(out, f))).digest("hex")}  ${f}`);
fs.writeFileSync(path.join(out, "SHA256SUMS"), sums.join("\n") + "\n");
console.log(sums.join("\n"));
