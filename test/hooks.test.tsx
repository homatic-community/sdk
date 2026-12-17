import { describe, expect, it } from "vitest";
import { useState } from "react";
import { Button, Text, Toggle, VStack, useConfig, useEntity, useService, useStorage, useRequest, useSubscription, useApi, useLocale, HomaticError } from "@homatic/sdk";
import { render } from "@homatic/testing";

describe("hooks", () => {
  it("useConfig and useEntity read the store and follow changes", async () => {
    function C() {
      const { sensor } = useConfig<{ sensor: string }>();
      const s = useEntity(sensor);
      return <Text>{`${s.attributes.friendly_name ?? "?"}: ${s.state}`}</Text>;
    }
    const r = await render(C, { config: { sensor: "sensor.t" }, entities: { "sensor.t": { state: "21", attributes: { friendly_name: "T" } } } });
    expect(r.text()).toBe("T: 21");
    await r.setEntity("sensor.t", { state: "22", attributes: { friendly_name: "T" } });
    expect(r.text()).toBe("T: 22");
  });

  it("useLocale defaults to English 24h and follows the host", async () => {
    function C() { const l = useLocale(); return <Text>{`${l.language} ${l.uses24h}`}</Text>; }
    expect((await render(C)).text()).toBe("en true");
    expect((await render(C, { locale: { language: "hu", uses24h: false } })).text()).toBe("hu false");
  });

  it("unknown entities read as unavailable", async () => {
    function C() { return <Text>{useEntity("light.nope").state}</Text>; }
    expect((await render(C)).text()).toBe("unavailable");
  });

  it("useService calls through the bridge and rejects with EDENIED outside the manifest", async () => {
    let err: unknown;
    function C() {
      const call = useService();
      return (
        <VStack>
          <Toggle onChange={() => call("light", "toggle", { entity_id: "light.a" })} />
          <Button onPress={() => call("lock", "unlock", {}).catch((e) => { err = e; })}>x</Button>
        </VStack>
      );
    }
    const r = await render(C, { manifest: { permissions: { services: ["light.toggle"] } } });
    await r.toggle(r.find("Toggle"), true);
    expect(r.calls).toEqual([{ domain: "light", service: "toggle", data: { entity_id: "light.a" }, target: undefined }]);
    await r.press(r.find("Button"));
    expect(err).toBeInstanceOf(HomaticError);
    expect((err as HomaticError).code).toBe("EDENIED");
  });

  it("useStorage persists and enforces the cap", async () => {
    let err: unknown;
    function C() {
      const [n, setN] = useStorage<number>("taps", 0);
      return <Button onPress={() => setN(n + 1).catch((e) => { err = e; })}>{`taps ${n}`}</Button>;
    }
    const r = await render(C, { manifest: { permissions: { storage: 11 } } });
    await r.press(r.find("Button"));
    expect(r.text()).toBe("taps 1");
    expect(r.storage.data).toEqual({ taps: 1 });
    // {"taps":99} is 11 bytes, {"taps":100} 12: over the cap.
    for (let i = 0; i < 120; i++) await r.press(r.find("Button"));
    expect((err as HomaticError).code).toBe("ELIMIT");
    expect(r.text()).toBe("taps 99");
  });

  it("integration hooks: request, subscription, api", async () => {
    let count = 1;
    function C() {
      const g = useRequest<{ text: string; count: number }>("p", { type: "p/greeting" });
      const [live, setLive] = useState<string>("");
      useSubscription("p", "p_updated", (d) => { setLive(JSON.stringify(d)); g.refresh(); });
      const api = useApi("p");
      return (
        <VStack>
          <Text>{g.loading ? "…" : `${g.data?.text} ${g.data?.count}`}</Text>
          <Text>{live}</Text>
          <Button onPress={() => api.post("p/wave", { entity_id: "light.a" })}>Wave</Button>
        </VStack>
      );
    }
    const r = await render(C, {
      manifest: { permissions: { integrations: ["p"] } },
      integrations: {
        p: {
          ws: (m) => ({ text: `hi ${m.type}`, count }),
          rest: (method, path) => { count++; return { ok: `${method} ${path}` }; },
        },
      },
    });
    expect(r.text()).toContain("hi p/greeting 1");
    expect(r.subscriptions()).toBe(1);
    await r.press(r.getByText("Wave"));
    await r.emit("p", "p_updated", { count: 2 });
    expect(r.text()).toContain("hi p/greeting 2");
    expect(r.text()).toContain('{"count":2}');
    r.unmount();
    await r.settle();
    expect(r.subscriptions()).toBe(0);
  });

  it("integrations outside the manifest are denied", async () => {
    function C() {
      const g = useRequest("other", { type: "x" });
      return <Text>{g.error?.code ?? "ok"}</Text>;
    }
    const r = await render(C, { manifest: { permissions: { integrations: [] } }, integrations: { other: { ws: () => 1 } } });
    expect(r.text()).toBe("EDENIED");
  });
});
