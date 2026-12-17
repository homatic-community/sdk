import { describe, expect, it } from "vitest";
import { createElement, useState } from "react";
import { Button, Text, VStack } from "@homatic/sdk";
import { SchemaError, defineStories, render, renderStory } from "@homatic/testing";

describe("@homatic/testing", () => {
  it("rejects props the app's schema rejects", async () => {
    function Bad() { return <VStack spacing={100}><Text>x</Text></VStack>; }
    await expect(render(Bad)).rejects.toThrow(/VStack.spacing: 100 out of range/);
    // An unknown prop or token (plain JS plugins aren't type-checked).
    function Token() { return createElement("Text", { color: "pink" }, "x"); }
    await expect(render(Token)).rejects.toBeInstanceOf(SchemaError);
    function Unknown() { return createElement("Marquee", {}); }
    await expect(render(Unknown)).rejects.toThrow(/unknown primitive Marquee/);
  });

  it("rejects text outside Text/Button and children of leaf primitives", async () => {
    function Loose() { return createElement("VStack", {}, "loose text"); }
    await expect(render(Loose)).rejects.toThrow(/text outside Text\/Button/);
    function Nested() { return createElement("Button", {}, createElement("Text", {}, "x")); }
    await expect(render(Nested)).rejects.toThrow(/Button takes only text/);
  });

  it("checks updates too, and reports commits to onCommit", async () => {
    function C() {
      const [n, setN] = useState(4);
      return <VStack spacing={n}><Button onPress={() => setN(99)}>grow</Button></VStack>;
    }
    const seen: (string | undefined)[] = [];
    const r = await render(C, { onCommit: (_t, e) => seen.push(e ? String(e) : undefined) });
    expect(seen).toEqual([undefined]);
    await expect(r.press(r.find("Button"))).rejects.toThrow(/out of range/);
    expect(seen[1]).toMatch(/SchemaError/);
  });

  it("renderStory applies the story's options and plays it", async () => {
    function C() {
      const [n, setN] = useState(0);
      return <Button onPress={() => setN(n + 1)}>{`taps ${n}`}</Button>;
    }
    const [s] = defineStories([{ name: "tapped twice", play: async (r) => { await r.press(r.find("Button")); await r.press(r.find("Button")); } }]);
    expect((await renderStory(C, s)).text()).toBe("taps 2");
  });
});
