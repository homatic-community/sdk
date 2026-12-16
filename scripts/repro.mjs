// npm run repro: builds twice from clean output dirs and fails unless every artifact is byte-identical.
// The release pipeline relies on this: a second, independent build must reproduce the published bytes.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputs = ["packages/runtime/dist", "dist"];

function buildOnce() {
  for (const d of outputs) fs.rmSync(path.join(root, d), { recursive: true, force: true });
  execFileSync("npm", ["run", "--silent", "build"], { cwd: root, stdio: ["ignore", "ignore", "inherit"] });
  const sums = {};
  for (const d of outputs) {
    for (const f of fs.readdirSync(path.join(root, d)).sort()) {
      sums[`${d}/${f}`] = createHash("sha256").update(fs.readFileSync(path.join(root, d, f))).digest("hex");
    }
  }
  return sums;
}

const a = buildOnce();
const b = buildOnce();
const diff = Object.keys({ ...a, ...b }).filter((k) => a[k] !== b[k]);
for (const [k, v] of Object.entries(b)) console.log(`${v}  ${k}`);
if (diff.length) {
  console.error(`Not reproducible: ${diff.join(", ")}`);
  process.exit(1);
}
console.log("reproducible: both builds are byte-identical");
