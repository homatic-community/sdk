// dist/primitives.schema.json from packages/sdk/src/primitives.spec.ts (the TS source of truth) plus the
// protocol limits; schemas/ is copied next to it. The app validates every op against this file.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PRIMITIVES, PLANNED_PRIMITIVES, COLOR_TOKENS, HEX_COLOR_PATTERN } from "../packages/sdk/src/primitives.spec.ts";
import { LIMITS } from "../packages/sdk/src/limits.ts";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "dist");

// A `data` prop's shape → JSON Schema (closed objects, bounded arrays). The app walks this same subset.
function shape(s) {
  switch (s.type) {
    case "number": return { type: s.nullable ? ["number", "null"] : "number", ...(s.min !== undefined && { minimum: s.min }), ...(s.max !== undefined && { maximum: s.max }) };
    case "string": return { type: "string", maxLength: s.maxLength, ...(s.pattern && { pattern: s.pattern }) };
    case "boolean": return { type: "boolean" };
    case "color": return { $ref: "#/$defs/color" };
    case "enum": return { type: "string", enum: [...s.values] };
    case "array": return { type: "array", maxItems: s.maxItems, items: shape(s.items) };
    case "object": return {
      type: "object", additionalProperties: false,
      properties: Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, shape(v)])),
      ...(s.required?.length && { required: [...s.required] }),
    };
  }
  throw new Error(`unknown shape type ${s.type}`);
}

function prop(p) {
  const d = { description: p.doc };
  switch (p.kind) {
    case "number": return { type: "number", minimum: p.min, maximum: p.max, ...d };
    case "string": return { type: "string", maxLength: p.maxLength, ...(p.pattern && { pattern: p.pattern }), ...d };
    case "enum": return { type: "string", enum: [...p.values], ...d };
    case "boolean": return { type: "boolean", ...d };
    case "callback": return { $ref: "#/$defs/callback", "x-payload": p.payload, ...d };
    // `x-kind` tells the app's parser what to build; the rest is plain JSON Schema.
    case "color": return { "x-kind": "color", anyOf: [{ $ref: "#/$defs/color" }, ...(p.extra?.length ? [{ type: "string", enum: [...p.extra] }] : [])], ...d };
    case "data": return {
      "x-kind": "data", "x-maxBytes": p.maxBytes, ...(p.total && { "x-total": { ...p.total } }), ...shape(p.shape), ...d,
    };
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
      color: { anyOf: [{ type: "string", enum: [...COLOR_TOKENS] }, { type: "string", pattern: HEX_COLOR_PATTERN }] },
      callback: { type: "object", additionalProperties: false, required: ["$cb"], properties: { $cb: { type: "integer", minimum: 1 } } },
      text: { type: "object", additionalProperties: false, required: ["value"], properties: { value: { type: "string", maxLength: LIMITS.maxTextLength } } },
    },
  };
}

// Writes only when run as a script (tests import primitivesSchema).
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const json = (o) => JSON.stringify(o, null, 2) + "\n";
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "primitives.schema.json"), json(primitivesSchema()));
  for (const f of ["manifest.schema.json", "profiles.json"]) fs.copyFileSync(path.join(root, "schemas", f), path.join(out, f));
  console.log("dist/primitives.schema.json, manifest.schema.json, profiles.json");
}
