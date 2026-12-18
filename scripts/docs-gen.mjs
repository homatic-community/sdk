// npm run docs:gen [-- --check]: fills the generated sections of docs/*.md from the sources of truth
// (schemas/manifest.schema.json, packages/sdk/src/primitives.spec.ts, limits.ts, schemas/profiles.json).
// A generated section sits between `<!-- generated:<name> -->` and `<!-- /generated -->`; everything else is
// hand-written. `--check` fails (exit 1) when a section is out of date, so CI catches stale docs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PRIMITIVES, PLANNED_PRIMITIVES, COLOR_TOKENS } from "../packages/sdk/src/primitives.spec.ts";
import { LIMITS } from "../packages/sdk/src/limits.ts";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const check = process.argv.includes("--check");
const readJSON = (p) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8"));
const cell = (s) => String(s ?? "").replaceAll("|", "\\|").replaceAll("\n", " ");
const code = (s) => "`" + s + "`";

// --- manifest ---------------------------------------------------------------------------------------------
function schemaType(s) {
  if (s.enum) return s.enum.map((v) => code(JSON.stringify(v))).join(" \\| ");
  if (s.type === "array") return `array of ${s.items ? schemaType(s.items) : "any"}`;
  if (s.type === "object") return "object";
  return s.type ?? "any";
}
function constraints(s) {
  const c = [];
  if (s.pattern) c.push(`pattern ${code(s.pattern)}`);
  if (s.minLength !== undefined) c.push(`min length ${s.minLength}`);
  if (s.maxLength !== undefined) c.push(`max length ${s.maxLength}`);
  if (s.minimum !== undefined) c.push(`≥ ${s.minimum}`);
  if (s.maximum !== undefined) c.push(`≤ ${s.maximum}`);
  if (s.maxItems !== undefined) c.push(`max ${s.maxItems} items`);
  if (s.items?.pattern) c.push(`items: ${code(s.items.pattern)}`);
  return c.join(", ");
}
function manifestRows(schema, prefix = "", required = schema.required ?? []) {
  const rows = [];
  for (const [k, s] of Object.entries(schema.properties ?? {})) {
    const name = prefix + k;
    rows.push(`| ${code(name)} | ${required.includes(k) ? "yes" : ""} | ${schemaType(s)} | ${cell(s.description)} | ${cell(constraints(s))} |`);
    if (s.type === "object" && s.properties) rows.push(...manifestRows(s, name + ".", s.required ?? []));
  }
  return rows;
}
function manifestSection() {
  const schema = readJSON("schemas/manifest.schema.json");
  return [
    "| Field | Required | Type | Meaning | Constraints |",
    "| --- | --- | --- | --- | --- |",
    ...manifestRows(schema),
  ].join("\n");
}

// --- primitives -------------------------------------------------------------------------------------------
function propType(p) {
  switch (p.kind) {
    case "number": return `number (${p.min}–${p.max})`;
    case "string": return `string (≤ ${p.maxLength}${p.pattern ? `, ${code(p.pattern)}` : ""})`;
    case "enum": return p.values.map((v) => code(JSON.stringify(v))).join(" \\| ");
    case "boolean": return "boolean";
    case "callback": return `callback → ${code(p.payload)}`;
    case "color": return `colour${p.extra?.length ? ` or ${p.extra.map((v) => code(JSON.stringify(v))).join(" \\| ")}` : ""}`;
    case "data": return `data ${code(shapeType(p.shape)).replaceAll("|", "\\|")} (≤ ${p.maxBytes} B${p.total ? `, ≤ ${p.total.max} ${code(p.total.key)} values in total` : ""})`;
  }
  return p.kind;
}
function shapeType(s) {
  switch (s.type) {
    case "number": return s.nullable ? "number | null" : "number";
    case "string": return "string";
    case "boolean": return "boolean";
    case "color": return "colour";
    case "enum": return s.values.map((v) => JSON.stringify(v)).join(" | ");
    case "array": return `${s.items.type === "object" || s.items.type === "enum" || s.items.nullable ? `(${shapeType(s.items)})` : shapeType(s.items)}[≤${s.maxItems}]`;
    case "object": return `{ ${Object.entries(s.properties).map(([k, v]) => `${k}${s.required?.includes(k) ? "" : "?"}: ${shapeType(v)}`).join("; ")} }`;
  }
  return s.type;
}
function primitivesSection() {
  const out = [];
  for (const [name, s] of Object.entries(PRIMITIVES)) {
    out.push(`### ${name}`, "", `Status: **${s.status}** · since SDK ${s.since} · children: ${s.children}`, "", s.doc, "");
    const props = Object.entries(s.props);
    if (props.length) {
      out.push("| Prop | Type | Meaning |", "| --- | --- | --- |");
      for (const [k, p] of props) out.push(`| ${code(k)} | ${propType(p)} | ${cell(p.doc)} |`);
      out.push("");
    }
  }
  if (Object.keys(PLANNED_PRIMITIVES).length) {
    out.push("### Planned primitives", "", "Not available yet. Rendering one fails the card with `EINVALID`.", "");
    out.push("| Primitive | Purpose |", "| --- | --- |");
    for (const [name, doc] of Object.entries(PLANNED_PRIMITIVES)) out.push(`| ${code(name)} | ${cell(doc)} |`);
    out.push("");
  }
  out.push(`Colour tokens: ${COLOR_TOKENS.map(code).join(", ")}. A colour prop also takes \`#rrggbb\` or \`#rrggbbaa\`.`);
  return out.join("\n");
}

// --- limits -----------------------------------------------------------------------------------------------
function limitsSection() {
  const src = fs.readFileSync(path.join(root, "packages/sdk/src/limits.ts"), "utf8");
  const docs = {};
  for (const m of src.matchAll(/\/\*\*\s*([^*]+?)\s*\*\/\s*\n\s*(\w+):/g)) docs[m[2]] = m[1];
  return [
    "| Limit | Value | Meaning |",
    "| --- | --- | --- |",
    ...Object.entries(LIMITS).map(([k, v]) => `| ${code(k)} | ${v} | ${cell(docs[k])} |`),
  ].join("\n");
}

// --- integration profiles ---------------------------------------------------------------------------------
function profilesSection() {
  const { profiles } = readJSON("schemas/profiles.json");
  const out = [];
  for (const [name, p] of Object.entries(profiles)) {
    out.push(`#### ${code(name)}`, "",
      `Status: **${p.status}** · version ${p.version} · since ${p.since}${p.debugOnly ? " · **DEBUG builds only (can't be published to prod)**" : ""}`,
      "", p.description, "", `Consent text: “${p.consent}”`, "");
    out.push("| Kind | Allowed | Validation |", "| --- | --- | --- |");
    for (const w of p.ws ?? []) out.push(`| WS request | ${code(w.type)} | fields: ${cell(w.fields)} |`);
    for (const e of p.events ?? []) out.push(`| Event subscription | ${code(e)} | payload filtered to the card's entities |`);
    for (const r of p.rest ?? []) out.push(`| REST | ${code(`${r.method} /api/${r.path}`)} | body: ${cell(r.body)} |`);
    for (const sv of p.services ?? []) out.push(`| Service call | ${code(sv.service)} | data: ${cell(sv.data)} (must also be in \`permissions.services\`) |`);
    out.push("");
  }
  return out.join("\n").trimEnd();
}

const sections = { manifest: manifestSection, primitives: primitivesSection, limits: limitsSection, profiles: profilesSection };

let stale = [];
for (const f of fs.readdirSync(path.join(root, "docs")).filter((f) => f.endsWith(".md"))) {
  const p = path.join(root, "docs", f);
  const before = fs.readFileSync(p, "utf8");
  const after = before.replace(/<!-- generated:(\w+) -->[\s\S]*?<!-- \/generated -->/g, (_, name) => {
    if (!sections[name]) throw new Error(`${f}: unknown generated section "${name}"`);
    return `<!-- generated:${name} -->\n<!-- Do not edit: npm run docs:gen -->\n\n${sections[name]()}\n\n<!-- /generated -->`;
  });
  if (after !== before) {
    if (check) stale.push(f); else { fs.writeFileSync(p, after); console.log(`docs/${f} updated`); }
  }
}
if (stale.length) {
  console.error(`Generated docs are out of date: ${stale.join(", ")}. Run npm run docs:gen and commit.`);
  process.exit(1);
}
