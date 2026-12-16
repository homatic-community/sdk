// Just enough semver for `sdk` ranges: exact, ^x.y.z, ~x.y.z and space-separated comparators (>=0.1.0 <0.3.0).
export function parse(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(v).trim());
  if (!m) throw new Error(`not a version: ${v}`);
  return m.slice(1).map(Number);
}
export function compare(a, b) {
  const x = parse(a), y = parse(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  return 0;
}
function comparators(range) {
  const out = [];
  for (const part of range.trim().split(/\s+/)) {
    let m;
    if ((m = /^\^(\d+\.\d+\.\d+)$/.exec(part))) {
      const [a, b, c] = parse(m[1]);
      const upper = a > 0 ? `${a + 1}.0.0` : b > 0 ? `0.${b + 1}.0` : `0.0.${c + 1}`;
      out.push([">=", m[1]], ["<", upper]);
    } else if ((m = /^~(\d+\.\d+\.\d+)$/.exec(part))) {
      const [a, b] = parse(m[1]);
      out.push([">=", m[1]], ["<", `${a}.${b + 1}.0`]);
    } else if ((m = /^(>=|<=|>|<|=)?(\d+\.\d+\.\d+)$/.exec(part))) {
      out.push([m[1] ?? "=", m[2]]);
    } else throw new Error(`unsupported range part: ${part}`);
  }
  return out;
}
export function satisfies(version, range) {
  return comparators(range).every(([op, v]) => {
    const c = compare(version, v);
    return { ">=": c >= 0, "<=": c <= 0, ">": c > 0, "<": c < 0, "=": c === 0 }[op];
  });
}
