/// <reference lib="dom" />
// The storybook page: plugins → stories in a sidebar, the selected story rendered with the real renderer against
// @homatic/testing's mock Home Assistant, a toolbar (light/dark, locale, width) and a log of what the card asked
// the host to do. No inline scripts or styles: it runs under the catalog's CSP (Trusted Types included).
import type { ComponentType } from "react";
import { render, type RenderOptions, type Rendered, type Story, type TreeNode } from "@homatic/testing";
import { fitRows, renderTree, type IconPaths, type SwipeDirection } from "./dom.ts";

/** The `Rendered` interactions for the 0.2 primitives (added to @homatic/testing alongside `press`/`toggle`). */
interface Interactions {
  longPress(n: TreeNode): Promise<void>;
  doubleTap(n: TreeNode): Promise<void>;
  tapAt(n: TreeNode, x: number, y: number): Promise<void>;
  dragAt(n: TreeNode, x: number, y: number, phase: "changed" | "ended"): Promise<void>;
  pressStart(n: TreeNode): Promise<void>;
  pressEnd(n: TreeNode): Promise<void>;
  swipe(n: TreeNode, direction: SwipeDirection): Promise<void>;
  page(n: TreeNode, index: number): Promise<void>;
  slide(n: TreeNode, value: number): Promise<void>;
  pick(n: TreeNode, value: string): Promise<void>;
  type(n: TreeNode, text: string, opts?: { submit?: boolean }): Promise<void>;
  select(n: TreeNode, point: { series: number; index: number }): Promise<void>;
  dismiss(n: TreeNode): Promise<void>;
}

export interface StorybookPlugin {
  id: string;
  manifest: { name?: string; version?: string; description?: string; cardChrome?: "card" | "none" } & NonNullable<RenderOptions["manifest"]>;
  Component: ComponentType;
  stories: Story[];
}

export interface Settings { scheme: "light" | "dark"; locale: "story" | "en" | "hu"; width: 390 | 600 }

const slug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** One story in `root`: the stage (card + error toast), the log of calls and requests, and the story's options.
 * Shared by the built-in page and the Storybook preview. `dispose` unmounts the card. */
export function mountStory(root: HTMLElement, p: StorybookPlugin, story: Story, settings: Settings, icons: IconPaths): { dispose(): void } {
  const stage = h("div", "sb-stage");
  // `cardChrome: "none"`: the app draws no card around the plugin (container cards).
  const bare = p.manifest.cardChrome === "none";
  const card = h("div", bare ? "hm-card hm-card-bare" : "hm-card");
  const toast = h("div", "sb-toast");
  const log = h("section", "sb-log");
  const config = h("details", "sb-config");
  stage.append(card, toast);
  root.replaceChildren(stage, log, config);

  let disposed = false;
  let r: Rendered | undefined;
  let error: unknown;
  let finished = false;
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  function showToast(text: string) {
    toast.textContent = text;
    toast.classList.add("sb-toast-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("sb-toast-on"), 4000);
  }
  // A rejected service call the card didn't catch: the app shows its error toast.
  const onRejection = (e: PromiseRejectionEvent) => {
    const code = (e.reason as { code?: string })?.code;
    showToast(code ? `Error toast: ${code}` : `Unhandled: ${String(e.reason)}`);
  };
  addEventListener("unhandledrejection", onRejection);

  let queued = false;
  const paint = () => {
    if (queued || disposed) return;
    queued = true;
    // Commits before render() resolves have no Rendered yet: nothing to draw unless they failed.
    requestAnimationFrame(() => { queued = false; if (!disposed && (r || error || finished)) draw(); });
  };
  const { name: _n, play, ...opts } = story;
  // A story's own theme and card width win over the toolbar; the frame grows to fit a wider card.
  const scheme = opts.theme?.colorScheme ?? settings.scheme;
  document.documentElement.dataset.scheme = scheme;
  // Like the app: the card is the window less 16 pt margins, and useLayout().width is its content width (less the
  // card's 12 pt padding), 334 in a 390 window. A story's own layout.width sizes the card around that content.
  const contentWidth = opts.layout?.width ?? settings.width - (bare ? 32 : 56);
  stage.style.width = `${Math.max(contentWidth, 40) + (bare ? 32 : 56)}px`;
  const options: RenderOptions = {
    manifest: p.manifest,
    ...opts,
    theme: { ...opts.theme, colorScheme: scheme },
    layout: { width: contentWidth, viewportWidth: settings.width, viewportHeight: 844, ...(opts.layout ?? {}) },
    ...(settings.locale !== "story" ? { locale: { language: settings.locale, uses24h: true } } : {}),
    onCommit: (_t, e) => { if (e && !error) error = e; paint(); },
  };
  (async () => {
    try {
      const rendered = await render(p.Component, options);
      if (disposed) { rendered.unmount(); return; }
      r = rendered;
      if (play) await play(rendered);
      await rendered.settle();
    } catch (e) { error ??= e; }
    finished = true;
    paint();
  })();

  function draw() {
    if (error || !r) {
      // The app's PluginErrorCard.
      const row = h("div", "hm-error");
      const icon = h("span", "hm-error-icon", "⚠");
      icon.setAttribute("aria-hidden", "true");
      const text = h("div", "hm-error-text");
      text.append(h("strong", undefined, p.manifest.name ?? p.id), h("span", undefined, error instanceof Error ? error.message : String(error ?? "Not rendered")));
      row.append(icon, text);
      card.replaceChildren(row);
    } else {
      const rr = r;
      const act = (f: () => Promise<void>) => f().catch((e) => { showToast(`Error toast: ${(e as { code?: string })?.code ?? String(e)}`); }).finally(() => drawLog());
      const rx = rr as Rendered & Partial<Interactions>;
      // Each interaction runs only if this @homatic/testing has it.
      const run = <K extends keyof Interactions>(k: K, ...args: Parameters<Interactions[K]>) =>
        act(() => {
          const f = rx[k] as ((...a: Parameters<Interactions[K]>) => Promise<void>) | undefined;
          return f ? f.apply(rx, args) : Promise.reject(new Error(`${k} needs a newer @homatic/testing`));
        });
      card.replaceChildren(renderTree(rr, icons, {
        press: (n: TreeNode) => act(() => rr.press(n)),
        toggle: (n: TreeNode, v: boolean) => act(() => rr.toggle(n, v)),
        longPress: (n) => run("longPress", n),
        doubleTap: (n) => run("doubleTap", n),
        tapAt: (n, x, y) => run("tapAt", n, x, y),
        dragAt: (n, x, y, phase) => run("dragAt", n, x, y, phase),
        pressStart: (n) => run("pressStart", n),
        pressEnd: (n) => run("pressEnd", n),
        swipe: (n, d) => run("swipe", n, d),
        page: (n, i) => run("page", n, i),
        slide: (n, v) => run("slide", n, v),
        pick: (n, v) => run("pick", n, v),
        type: (n, v, submit) => run("type", n, v, { submit }),
        select: (n, series, index) => run("select", n, { series, index }),
        dismiss: (n) => run("dismiss", n),
      }));
      fitRows(card);
    }
    drawLog();
    const { name: _n, play: _p, onCommit: _o, integrations: _i, ...shown } = story;
    const pre = h("pre", undefined, JSON.stringify(shown, null, 2));
    config.replaceChildren(h("summary", undefined, "Story options"), pre);
  }

  function drawLog() {
    const calls = r?.calls ?? [];
    const requests = r?.requests ?? [];
    const list = (heading: string, items: string[], empty: string) => {
      const sec = h("div", "sb-log-col");
      sec.append(h("h3", undefined, `${heading} (${items.length})`));
      const ol = h("ol");
      for (const it of items) ol.append(h("li", undefined, it));
      if (!items.length) ol.append(h("li", "sb-empty", empty));
      sec.append(ol);
      return sec;
    };
    log.replaceChildren(
      list("Service calls", calls.map((c) => `${c.domain}.${c.service} ${JSON.stringify(c.data)}${c.target ? ` → ${JSON.stringify(c.target)}` : ""}`), "None yet: press a button or flip a toggle"),
      list("Bridge requests", requests.map((q) => `${q.kind} ${JSON.stringify(q.payload)}`), "None"),
    );
  }

  return {
    dispose() {
      disposed = true;
      clearTimeout(toastTimer);
      removeEventListener("unhandledrejection", onRejection);
      r?.unmount();
    },
  };
}

export function start(plugins: StorybookPlugin[], icons: IconPaths) {
  const saved = (() => { try { return JSON.parse(localStorage.getItem("homatic-storybook") ?? "{}"); } catch { return {}; } })();
  const settings: Settings = {
    scheme: saved.scheme === "dark" || (!saved.scheme && matchMedia("(prefers-color-scheme: dark)").matches) ? "dark" : "light",
    locale: ["en", "hu"].includes(saved.locale) ? saved.locale : "story",
    width: saved.width === 600 ? 600 : 390,
  };
  const save = () => localStorage.setItem("homatic-storybook", JSON.stringify(settings));

  // Layout
  const app = h("div", "sb-app");
  const side = h("nav", "sb-side");
  const main = h("main", "sb-main");
  const bar = h("div", "sb-bar");
  const title = h("h1", "sb-title");
  const meta = h("p", "sb-meta");
  const view = h("div");
  main.append(bar, title, meta, view);
  app.append(side, main);
  document.body.append(app);

  // Toolbar
  function segmented<T extends string | number>(name: string, options: [T, string][], get: () => T, set: (v: T) => void) {
    const g = h("div", "sb-seg");
    g.setAttribute("role", "group");
    g.setAttribute("aria-label", name);
    for (const [v, text] of options) {
      const b = h("button", "sb-seg-btn", text);
      b.type = "button";
      b.addEventListener("click", () => { set(v); save(); apply(); show(); });
      g.append(b);
    }
    const sync = () => g.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", String(options[i][0] === get())));
    syncs.push(sync);
    return g;
  }
  const syncs: (() => void)[] = [];
  const replay = h("button", "sb-replay", "↻ Replay");
  replay.type = "button";
  replay.addEventListener("click", () => show());
  bar.append(
    segmented("Appearance", [["light", "Light"], ["dark", "Dark"]], () => settings.scheme, (v) => { settings.scheme = v; }),
    segmented("Language", [["story", "Story"], ["en", "en"], ["hu", "hu"]], () => settings.locale, (v) => { settings.locale = v; }),
    segmented("Width", [[390, "390"], [600, "600"]], () => settings.width, (v) => { settings.width = v; }),
    replay,
  );
  function apply() {
    document.documentElement.dataset.scheme = settings.scheme;
    syncs.forEach((s) => s());
  }

  // Sidebar
  const brand = h("div", "sb-brand", "Homatic storybook");
  side.append(brand);
  const links = new Map<string, HTMLAnchorElement>();
  for (const p of plugins) {
    const sec = h("section", "sb-plugin");
    sec.id = `plugin-${p.id}`;
    sec.append(h("h2", undefined, p.manifest.name ?? p.id));
    const ul = h("ul");
    for (const s of p.stories) {
      const a = h("a", undefined, s.name);
      a.href = `#${p.id}/${slug(s.name)}`;
      links.set(`${p.id}/${slug(s.name)}`, a);
      const li = h("li");
      li.append(a);
      ul.append(li);
    }
    if (!p.stories.length) ul.append(h("li", "sb-empty", "No stories"));
    sec.append(ul);
    side.append(sec);
  }

  function selected(): [StorybookPlugin, Story] | undefined {
    const [id, s] = decodeURIComponent(location.hash.slice(1)).split("/");
    const p = plugins.find((x) => x.id === id) ?? plugins[0];
    if (!p || !p.stories.length) return undefined;
    return [p, p.stories.find((x) => slug(x.name) === s) ?? p.stories[0]];
  }

  let current: { dispose(): void } | undefined;
  function show() {
    const sel = selected();
    links.forEach((a) => a.removeAttribute("aria-current"));
    current?.dispose();
    current = undefined;
    if (!sel) { title.textContent = "No stories"; meta.textContent = "Add a stories.tsx to a plugin (see docs/storybook.md)."; view.replaceChildren(); return; }
    const [p, story] = sel;
    links.get(`${p.id}/${slug(story.name)}`)?.setAttribute("aria-current", "page");
    document.title = `${story.name} · ${p.manifest.name ?? p.id} · Homatic storybook`;
    title.textContent = `${p.manifest.name ?? p.id} › ${story.name}`;
    meta.textContent = [p.manifest.version && `v${p.manifest.version}`, p.manifest.description].filter(Boolean).join(" · ");
    current = mountStory(view, p, story, settings, icons);
  }

  addEventListener("hashchange", () => show());
  apply();
  show();
}
