// A small Jinja subset, so `useTemplate` stories and tests render the usual Home Assistant row templates without HA:
// `{{ expr }}`, `{% if %}/{% elif %}/{% else %}/{% endif %}`, `{# comments #}`; literals, `config.entity`-style
// variables, `states('id')`, `states.sensor.x.state`, `state_attr`, `is_state`, `is_state_attr`, `has_value`,
// `iif`, arithmetic, comparisons, `and`/`or`/`not`, `in`, `~` and the filters round, int, float, upper, lower,
// title, capitalize, default, replace, trim, length, abs, string. Numbers print like JS (`round` gives `50`, HA
// prints `50.0`). Anything else throws (the mock then sends the
// error event HA would); give such templates a `templates` fixture instead.
import type { HassEntity, JSONValue } from "@homatic/sdk";

type V = JSONValue | undefined | StatesRef;
class StatesRef { constructor(readonly path: string[]) {} }

export function renderMockTemplate(src: string, vars: Record<string, JSONValue>, entities: Record<string, HassEntity>): string {
  const parts = src.split(/(\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}|\{#[\s\S]*?#\})/);
  // Each frame: are we emitting, has a branch already been taken, is the parent emitting.
  const stack: { on: boolean; taken: boolean; parent: boolean }[] = [];
  const on = () => stack.length === 0 || stack[stack.length - 1].on;
  let out = "";
  for (const p of parts) {
    if (p.startsWith("{#")) continue;
    if (p.startsWith("{{")) { if (on()) out += str(evaluate(p.slice(2, -2), vars, entities)); continue; }
    if (p.startsWith("{%")) {
      const tag = p.slice(2, -2).replace(/^-|-$/g, "").trim();
      const [kw] = tag.split(/\s+/);
      const rest = tag.slice(kw.length);
      if (kw === "if") {
        const parent = on();
        const c = parent && truthy(evaluate(rest, vars, entities));
        stack.push({ on: c, taken: c, parent });
      } else if (kw === "elif" || kw === "else") {
        const f = stack[stack.length - 1];
        if (!f) throw new Error(`template: {% ${kw} %} without if`);
        const c = f.parent && !f.taken && (kw === "else" || truthy(evaluate(rest, vars, entities)));
        f.on = c; f.taken ||= c;
      } else if (kw === "endif") {
        if (!stack.pop()) throw new Error("template: {% endif %} without if");
      } else throw new Error(`template: {% ${kw} %} is not supported by the mock`);
      continue;
    }
    if (on()) out += p;
  }
  if (stack.length) throw new Error("template: missing {% endif %}");
  return out;
}

function str(v: V): string {
  if (v === undefined || v === null) return v === null ? "None" : "";
  if (v instanceof StatesRef) throw new Error("template: states.<domain> is not a value");
  if (typeof v === "boolean") return v ? "True" : "False";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(v);
  if (typeof v === "string") return v;
  return JSON.stringify(v);
}

function truthy(v: V): boolean {
  if (Array.isArray(v)) return v.length > 0;
  if (v && typeof v === "object" && !(v instanceof StatesRef)) return Object.keys(v).length > 0;
  return !!v;
}

function num(v: V): number {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : typeof v === "boolean" ? Number(v) : NaN;
  if (Number.isNaN(n)) throw new Error(`template: ${JSON.stringify(v)} is not a number`);
  return n;
}

type Tok = { t: "num" | "str" | "id" | "op"; v: string };

function lex(src: string): Tok[] {
  const toks: Tok[] = [];
  const re = /\s*(?:(\d+(?:\.\d+)?)|'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|([A-Za-z_][A-Za-z0-9_]*)|(==|!=|<=|>=|\/\/|[-+*/%<>()[\].,|~:]))/y;
  let i = 0;
  while (i < src.length) {
    if (/^\s*$/.test(src.slice(i))) break;
    re.lastIndex = i;
    const m = re.exec(src);
    if (!m) throw new Error(`template: can't read "${src.slice(i).trim()}"`);
    i = re.lastIndex;
    if (m[1] !== undefined) toks.push({ t: "num", v: m[1] });
    else if (m[2] !== undefined) toks.push({ t: "str", v: m[2].replace(/\\(.)/g, "$1") });
    else if (m[3] !== undefined) toks.push({ t: "str", v: m[3].replace(/\\(.)/g, "$1") });
    else if (m[4] !== undefined) toks.push({ t: "id", v: m[4] });
    else toks.push({ t: "op", v: m[5] });
  }
  return toks;
}

function evaluate(src: string, vars: Record<string, JSONValue>, entities: Record<string, HassEntity>): V {
  const toks = lex(src.replace(/^-|-$/g, ""));
  let i = 0;
  const peek = (v?: string) => toks[i] && (v === undefined || toks[i].v === v) ? toks[i] : undefined;
  const isOp = (v: string) => toks[i]?.t === "op" && toks[i].v === v;
  const isKw = (v: string) => toks[i]?.t === "id" && toks[i].v === v;
  const expect = (v: string) => { if (!peek(v)) throw new Error(`template: expected "${v}"`); i++; };

  const entity = (id: V): HassEntity | undefined => typeof id === "string" ? entities[id] : undefined;
  const fns: Record<string, (...a: V[]) => V> = {
    states: (id) => entity(id)?.state ?? "unknown",
    state_attr: (id, a) => (entity(id)?.attributes as Record<string, JSONValue> | undefined)?.[String(a)] ?? null,
    is_state: (id, s) => Array.isArray(s) ? s.includes(entity(id)?.state ?? "") : entity(id)?.state === s,
    is_state_attr: (id, a, v) => (entity(id)?.attributes as Record<string, JSONValue> | undefined)?.[String(a)] === v,
    has_value: (id) => { const s = entity(id)?.state; return s !== undefined && s !== "unknown" && s !== "unavailable"; },
    iif: (c, a, b) => truthy(c) ? (a ?? true) : (b ?? false),
    float: (v, d) => { try { return num(v); } catch (e) { if (d !== undefined) return d; throw e; } },
    int: (v, d) => { try { return Math.trunc(num(v)); } catch (e) { if (d !== undefined) return d; throw e; } },
  };
  const filters: Record<string, (v: V, ...a: V[]) => V> = {
    round: (v, n) => { const p = 10 ** (n === undefined ? 0 : num(n)); return Math.round(num(v) * p) / p; },
    int: (v, d) => fns.int(v, d),
    float: (v, d) => fns.float(v, d),
    upper: (v) => str(v).toUpperCase(),
    lower: (v) => str(v).toLowerCase(),
    title: (v) => str(v).replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase()),
    capitalize: (v) => { const s = str(v); return s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : s; },
    default: (v, d) => v === undefined || v === null ? d : v,
    replace: (v, a, b) => str(v).split(str(a)).join(str(b)),
    trim: (v) => str(v).trim(),
    length: (v) => Array.isArray(v) || typeof v === "string" ? v.length : 0,
    abs: (v) => Math.abs(num(v)),
    string: (v) => str(v),
  };

  function args(): V[] {
    const a: V[] = [];
    expect("(");
    while (!isOp(")")) { a.push(or()); if (isOp(",")) i++; else break; }
    expect(")");
    return a;
  }
  function member(base: V, key: string): V {
    if (base instanceof StatesRef) {
      const path = [...base.path, key];
      if (path.length < 2) return new StatesRef(path);
      const e = entities[`${path[0]}.${path[1]}`];
      if (path.length === 2) return e ? (e as unknown as JSONValue) : undefined;
      return undefined;
    }
    if (Array.isArray(base) && /^\d+$/.test(key)) return base[Number(key)];
    if (base && typeof base === "object") return (base as Record<string, JSONValue>)[key];
    return undefined;
  }
  function primary(): V {
    const t = toks[i++];
    if (!t) throw new Error("template: unexpected end");
    let v: V;
    if (t.t === "num") v = Number(t.v);
    else if (t.t === "str") v = t.v;
    else if (t.t === "op" && t.v === "(") { v = or(); expect(")"); }
    else if (t.t === "op" && t.v === "[") {
      const a: V[] = [];
      while (!isOp("]")) { a.push(or()); if (isOp(",")) i++; else break; }
      expect("]");
      v = a as JSONValue;
    } else if (t.t === "id") {
      if (t.v === "True" || t.v === "true") v = true;
      else if (t.v === "False" || t.v === "false") v = false;
      else if (t.v === "None" || t.v === "none") v = null;
      else if (isOp("(")) {
        const f = fns[t.v];
        if (!f) throw new Error(`template: ${t.v}() is not supported by the mock`);
        v = f(...args());
      } else if (t.v === "states") v = new StatesRef([]);
      else v = vars[t.v];
    } else throw new Error(`template: unexpected "${t.v}"`);
    for (;;) {
      if (isOp(".")) { i++; const k = toks[i++]; if (k?.t !== "id") throw new Error("template: expected a name after ."); v = member(v, k.v); }
      else if (isOp("[")) { i++; const k = or(); expect("]"); v = member(v, str(k)); }
      else if (isOp("|")) {
        i++;
        const k = toks[i++];
        const f = k?.t === "id" ? filters[k.v] : undefined;
        if (!f) throw new Error(`template: filter ${k?.v} is not supported by the mock`);
        v = f(v, ...(isOp("(") ? args() : []));
      } else return v;
    }
  }
  function unary(): V {
    if (isOp("-")) { i++; return -num(unary()); }
    return primary();
  }
  function mul(): V {
    let v = unary();
    while (isOp("*") || isOp("/") || isOp("//") || isOp("%")) {
      const op = toks[i++].v;
      const r = num(unary());
      v = op === "*" ? num(v) * r : op === "/" ? num(v) / r : op === "//" ? Math.floor(num(v) / r) : num(v) % r;
    }
    return v;
  }
  function add(): V {
    let v = mul();
    while (isOp("+") || isOp("-") || isOp("~")) {
      const op = toks[i++].v;
      const r = mul();
      v = op === "~" ? str(v) + str(r) : op === "+" && typeof v === "string" && typeof r === "string" ? v + r : op === "+" ? num(v) + num(r) : num(v) - num(r);
    }
    return v;
  }
  function cmp(): V {
    let v = add();
    for (;;) {
      const neg = isKw("not") && toks[i + 1]?.v === "in";
      if (neg) i++;
      if (isKw("in")) {
        i++;
        const r = add();
        const has = Array.isArray(r) ? r.some((x) => x === v) : typeof r === "string" ? r.includes(str(v)) : false;
        v = neg ? !has : has;
        continue;
      }
      const op = ["==", "!=", "<", ">", "<=", ">="].find((o) => isOp(o));
      if (!op) return v;
      i++;
      const r = add();
      const both = typeof v === "number" && typeof r === "number";
      const a = both ? v as number : v, b = both ? r as number : r;
      v = op === "==" ? a === b : op === "!=" ? a !== b
        : op === "<" ? num(a) < num(b) : op === ">" ? num(a) > num(b) : op === "<=" ? num(a) <= num(b) : num(a) >= num(b);
    }
  }
  function not(): V {
    if (isKw("not")) { i++; return !truthy(not()); }
    return cmp();
  }
  function and(): V {
    let v = not();
    while (isKw("and")) { i++; const r = not(); v = truthy(v) ? r : v; }
    return v;
  }
  function or(): V {
    let v = and();
    while (isKw("or")) { i++; const r = and(); v = truthy(v) ? v : r; }
    // Inline if: `a if cond else b`.
    if (isKw("if")) {
      i++;
      const c = or();
      let b: V = "";
      if (isKw("else")) { i++; b = or(); }
      return truthy(c) ? v : b;
    }
    return v;
  }
  const v = or();
  if (i < toks.length) throw new Error(`template: unexpected "${toks[i].v}"`);
  return v;
}
