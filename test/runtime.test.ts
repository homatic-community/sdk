import { beforeAll, describe, expect, it } from "vitest";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { build, pack, validate, untgz } from "@homatic/cli";
import { OpTree, textOf } from "@homatic/testing";

const root = path.resolve(import.meta.dirname, "..");
const fixture = path.join(root, "test/fixtures/mini");
let prelude = "";
let bundle = "";

beforeAll(async () => {
  execFileSync("node", ["packages/runtime/build.mjs"], { cwd: root });
  prelude = fs.readFileSync(path.join(root, "packages/runtime/dist/homatic-runtime.js"), "utf8");
  await build(fixture);
  bundle = fs.readFileSync(path.join(fixture, "dist/plugin.bundle.js"), "utf8");
});

/** A bare context like JSC's: no timers, no console, no MessageChannel; `__host` records calls. */
function context() {
  const commits: [number, unknown[]][] = [];
  const requests: { root: number; id: number; kind: string; payload: unknown }[] = [];
  const timers = new Map<number, number>();
  const logs: string[] = [];
  const host = Object.freeze({
    commit: (r: number, ops: string) => commits.push([r, JSON.parse(ops)]),
    request: (r: number, id: number, kind: string, p: string) => requests.push({ root: r, id, kind, payload: JSON.parse(p) }),
    setTimeout: (id: number, ms: number) => timers.set(id, ms),
    clearTimeout: (id: number) => timers.delete(id),
    log: (level: string, m: string) => logs.push(`${level}: ${m}`),
  });
  const sandbox = vm.createContext({ __host: host });
  vm.runInContext("delete globalThis.console", sandbox); // V8 has one, JSC doesn't
  for (const k of ["setTimeout", "setInterval", "clearTimeout", "queueMicrotask", "MessageChannel", "console", "process"]) {
    expect(vm.runInContext(`typeof ${k}`, sandbox)).toMatch(/undefined/);
  }
  vm.runInContext(prelude, sandbox);
  vm.runInContext(bundle, sandbox);
  const h = vm.runInContext("__homatic", sandbox);
  const tree = new OpTree();
  const flushTimers = () => { for (const id of [...timers.keys()]) { timers.delete(id); h.fire(id); } };
  return { h, sandbox, commits, requests, timers, logs, tree, flushTimers };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe("runtime prelude in a bare context", () => {
  it("defines the plugin, mounts, commits, dispatches, pushes state", async () => {
    const c = context();
    expect(c.h.protocol).toBe(1);
    expect(c.h.isDefined()).toBe(true);
    c.h.mount(7, JSON.stringify({
      config: { light: "light.a" },
      entities: { "light.a": { entity_id: "light.a", state: "off", attributes: { friendly_name: "A" }, last_changed: "", last_updated: "" } },
      theme: { colorScheme: "dark" }, epoch: 1,
    }));
    expect(c.commits).toHaveLength(1);
    expect(c.commits[0][0]).toBe(7);
    c.commits.forEach(([, ops]) => c.tree.apply(ops as never));
    expect(textOf(c.tree.root)).toContain("A: off");

    // timer from useEffect → host timer → fire → re-render
    for (let i = 0; i < 5; i++) { await tick(); c.flushTimers(); } // scheduler task runs the effect, then its timer fires
    await tick();
    c.commits.slice(1).forEach(([, ops]) => c.tree.apply(ops as never));
    expect(textOf(c.tree.root)).toContain("A: off timer");

    // entity push
    const n = c.commits.length;
    c.h.pushState(7, JSON.stringify({ entities: { "light.a": { entity_id: "light.a", state: "on", attributes: { friendly_name: "A" }, last_changed: "", last_updated: "" } } }));
    await tick();
    c.commits.slice(n).forEach(([, ops]) => c.tree.apply(ops as never));
    expect(textOf(c.tree.root)).toContain("A: on");

    // toggle → service request
    const toggle = [...c.tree.nodes.values()].find((x) => x.type === "Toggle")!;
    c.h.dispatch(7, (toggle.props.onChange as { $cb: number }).$cb, JSON.stringify({ value: false }));
    await tick();
    expect(c.requests.at(-1)).toMatchObject({ root: 7, kind: "service", payload: { domain: "light", service: "toggle", data: { entity_id: "light.a" } } });
    c.h.resolve(c.requests.at(-1)!.id, true, "null");

    // button → local state
    const m = c.commits.length;
    const btn = [...c.tree.nodes.values()].find((x) => x.type === "Button")!;
    c.h.dispatch(7, (btn.props.onPress as { $cb: number }).$cb, "{}");
    await tick();
    c.commits.slice(m).forEach(([, ops]) => c.tree.apply(ops as never));
    expect(textOf(c.tree.root)).toContain("n=1");

    c.h.unmount(7);
    expect(JSON.parse(c.h.stats())).toMatchObject({ roots: 0 });
  });

  it("__homatic can't be replaced and define works once", () => {
    const c = context();
    vm.runInContext("try { __homatic = 1 } catch (e) {}; try { __homatic.mount = null } catch (e) {}", c.sandbox);
    expect(typeof vm.runInContext("__homatic.mount", c.sandbox)).toBe("function");
    expect(() => vm.runInContext("__homatic.define(function(){})", c.sandbox)).toThrow(/already defined/);
  });
});

describe("cli", () => {
  it("validates the fixture", () => {
    const r = validate(fixture);
    expect(r.errors).toEqual([]);
  });

  it("accepts cardChrome card / none and nothing else", () => {
    const tmp = fs.mkdtempSync(path.join(root, "test/.tmp-"));
    try {
      const m = JSON.parse(fs.readFileSync(path.join(fixture, "manifest.json"), "utf8"));
      fs.copyFileSync(path.join(fixture, "package.json"), path.join(tmp, "package.json"));
      const run = (v: string) => { fs.writeFileSync(path.join(tmp, "manifest.json"), JSON.stringify({ ...m, cardChrome: v })); return validate(tmp).errors.join("\n"); };
      expect(run("none")).not.toMatch(/cardChrome/);
      expect(run("card")).not.toMatch(/cardChrome/);
      expect(run("glass")).toMatch(/cardChrome/);
    } finally { fs.rmSync(tmp, { recursive: true }); }
  });

  it("rejects network, unknown profiles, scripts and ranges", () => {
    const tmp = fs.mkdtempSync(path.join(root, "test/.tmp-"));
    try {
      const m = JSON.parse(fs.readFileSync(path.join(fixture, "manifest.json"), "utf8"));
      m.permissions.network = { domains: [{ host: "api.example.com", purpose: "x" }] };
      m.permissions.integrations = ["nope", "homatic_hello", "scheduler"];
      fs.writeFileSync(path.join(tmp, "manifest.json"), JSON.stringify(m));
      fs.writeFileSync(path.join(tmp, "package.json"), JSON.stringify({ version: "1.0.0", scripts: { postinstall: "curl x" }, dependencies: { lodash: "^4.0.0" } }));
      const r = validate(tmp, { prod: true });
      expect(r.errors.join("\n")).toMatch(/network is planned/);
      expect(r.errors.join("\n")).toMatch(/unknown profile "nope"/);
      expect(r.errors.join("\n")).not.toMatch(/homatic_hello/); // a known profile, allowed on prod since 0.1.1
      expect(r.errors.join("\n")).not.toMatch(/scheduler/);
      expect(r.errors.join("\n")).toMatch(/script "postinstall"/);
      expect(r.errors.join("\n")).toMatch(/lodash.*exact version/);
    } finally { fs.rmSync(tmp, { recursive: true }); }
  });

  it("packs deterministically", async () => {
    const a = pack(fixture);
    const bytesA = fs.readFileSync(a.file);
    await build(fixture);
    const b = pack(fixture);
    expect(b.sha256).toBe(a.sha256);
    expect(createHash("sha256").update(bytesA).digest("hex")).toBe(a.sha256);
    expect(bytesA[9]).toBe(255);
    const files = await untgz(bytesA);
    expect(files.map((f: { name: string }) => f.name)).toEqual(["manifest.json", "plugin.bundle.js"]);
  });
});
