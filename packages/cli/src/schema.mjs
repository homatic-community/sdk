// A small JSON Schema validator for the keywords our schemas use (type, required, properties,
// additionalProperties, pattern, enum, min/maxLength, minimum/maximum, items, min/maxItems, uniqueItems, $ref).
// No dependency, so validation behaves the same in CI and on a contributor's machine.
export function validate(schema, value, root = schema, at = "") {
  const errors = [];
  const fail = (msg) => errors.push(`${at || "(root)"}: ${msg}`);
  if (schema.$ref) {
    const target = schema.$ref.replace(/^#\//, "").split("/").reduce((o, k) => o?.[k], root);
    if (!target) { fail(`unresolved ${schema.$ref}`); return errors; }
    return validate(target, value, root, at);
  }
  const type = Array.isArray(value) ? "array" : value === null ? "null" : typeof value;
  if (schema.type) {
    const ok = schema.type === "integer" ? Number.isInteger(value) : schema.type === type;
    if (!ok) { fail(`expected ${schema.type}, got ${type}`); return errors; }
  }
  if (schema.enum && !schema.enum.includes(value)) fail(`must be one of ${schema.enum.join(", ")}`);
  if (type === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) fail(`shorter than ${schema.minLength}`);
    if (schema.maxLength !== undefined && value.length > schema.maxLength) fail(`longer than ${schema.maxLength}`);
    if (schema.pattern && !new RegExp(schema.pattern, "u").test(value)) fail(`does not match ${schema.pattern}`);
  }
  if (type === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) fail(`below ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) fail(`above ${schema.maximum}`);
  }
  if (type === "array") {
    if (schema.minItems !== undefined && value.length < schema.minItems) fail(`fewer than ${schema.minItems} items`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) fail(`more than ${schema.maxItems} items`);
    if (schema.uniqueItems && new Set(value.map((v) => JSON.stringify(v))).size !== value.length) fail("items must be unique");
    if (schema.items) value.forEach((v, i) => errors.push(...validate(schema.items, v, root, `${at}[${i}]`)));
  }
  if (type === "object") {
    for (const k of schema.required ?? []) if (!(k in value)) fail(`missing ${k}`);
    for (const [k, v] of Object.entries(value)) {
      const p = schema.properties?.[k];
      if (p) errors.push(...validate(p, v, root, at ? `${at}.${k}` : k));
      else if (schema.additionalProperties === false) fail(`unknown key ${k}`);
    }
  }
  return errors;
}
