// npm run lint: repository rules tsc can't check.
//   - every package has the root version (lockstep releases) and pins dependencies exactly
//   - CHANGELOG.md has a section for the root version
//   - no console.* in the SDK/renderer/runtime sources (plugins log through the host bridge)
//   - every profile named in docs exists in schemas/profiles.json
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const errors = [];
const rootPkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const version = rootPkg.version;

const exact = (spec) => /^\d+\.\d+\.\d+$/.test(spec);
for (const field of ["dependencies", "devDependencies"]) {
  for (const [n, s] of Object.entries(rootPkg[field] ?? {})) if (!exact(s)) errors.push(`package.json ${field}.${n}: "${s}" is not an exact version`);
}
for (const ws of rootPkg.workspaces) {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, ws, "package.json"), "utf8"));
  if (pkg.version !== version) errors.push(`${ws}: version ${pkg.version} ≠ ${version}`);
  for (const field of ["dependencies", "peerDependencies"]) {
    for (const [n, s] of Object.entries(pkg[field] ?? {})) {
      if (n.startsWith("@homatic/")) { if (s !== version) errors.push(`${ws}: ${n} must be "${version}", is "${s}"`); }
      else if (!exact(s) && field === "dependencies") errors.push(`${ws}: ${field}.${n} "${s}" is not exact`);
    }
  }
}

const changelog = fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8");
if (!new RegExp(`^## ${version.replaceAll(".", "\\.")}\\b`, "m").test(changelog)) errors.push(`CHANGELOG.md has no "## ${version}" section`);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
}
for (const pkg of ["sdk", "renderer", "runtime"]) {
  for (const f of walk(path.join(root, "packages", pkg, "src")).filter((f) => /\.tsx?$/.test(f))) {
    fs.readFileSync(f, "utf8").split("\n").forEach((line, i) => {
      if (/\bconsole\.(log|warn|error|info|debug)\(/.test(line) && !/lint-allow-console/.test(line)) {
        errors.push(`${path.relative(root, f)}:${i + 1}: console.* (use the host bridge's log)`);
      }
    });
  }
}

const { profiles } = JSON.parse(fs.readFileSync(path.join(root, "schemas/profiles.json"), "utf8"));
for (const f of fs.readdirSync(path.join(root, "docs")).filter((f) => f.endsWith(".md"))) {
  for (const m of fs.readFileSync(path.join(root, "docs", f), "utf8").matchAll(/integrations":\s*\[([^\]]*)\]/g)) {
    for (const name of m[1].match(/"([a-z_]+)"/g) ?? []) {
      const n = name.slice(1, -1);
      if (!profiles[n]) errors.push(`docs/${f}: example uses unknown profile "${n}"`);
    }
  }
}

if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log("lint ok");
