// dist/primitives.schema.json from packages/sdk/src/primitives.spec.ts (the TS source of truth) plus the
// protocol limits; schemas/ is copied next to it. The app validates every op against this file.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PRIMITIVES, PLANNED_PRIMITIVES, COLOR_TOKENS } from "../packages/sdk/src/primitives.spec.ts";
import { LIMITS } from "../packages/sdk/src/limits.ts";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "dist");
fs.mkdirSync(out, { recursive: true });

function prop(p) {
  const d = { description: p.doc };
  switch (p.kind) {
    case "number": return { type: "number", minimum: p.min, maximum: p.max, ...d };
    case "string": return { type: "string", maxLength: p.maxLength, ...d };
    case "enum": return { type: "string", enum: [...p.values], ...d };
    case "boolean": return { type: "boolean", ...d };
    case "callback": return { $ref: "#/$defs/callback", "x-payload": p.payload, ...d };
  }
  throw new Error(`unknown prop kind ${p.kind}`);
}

export function primitivesSchema() {
  const primitives = {};
  for (const [name, s] of Object.entries(PRIMITIVES)) {
    primitives[name] = {
      description: s.doc, "x-status": s.status, "x-since": s.since, "x-children": s.children,
      type: "object", additionalProperties: false,
      properties: Object.fromEntries(Object.entries(s.props).map(([k, p]) => [k, prop(p)])),
    };
  }
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "https://homatic.app/schemas/primitives.v1.json",
    title: "Homatic primitives (protocol v1)",
    protocol: 1,
    colorTokens: [...COLOR_TOKENS],
    limits: LIMITS,
    primitives,
    planned: PLANNED_PRIMITIVES,
    $defs: {
      callback: { type: "object", additionalProperties: false, required: ["$cb"], properties: { $cb: { type: "integer", minimum: 1 } } },
      text: { type: "object", additionalProperties: false, required: ["value"], properties: { value: { type: "string", maxLength: LIMITS.maxTextLength } } },
    },
  };
}

const json = (o) => JSON.stringify(o, null, 2) + "\n";
fs.writeFileSync(path.join(out, "primitives.schema.json"), json(primitivesSchema()));
for (const f of ["manifest.schema.json", "profiles.json"]) fs.copyFileSync(path.join(root, "schemas", f), path.join(out, f));
console.log("dist/primitives.schema.json, manifest.schema.json, profiles.json");
