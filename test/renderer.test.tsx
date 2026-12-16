import { describe, expect, it } from "vitest";
import { useState } from "react";
import { createRenderer, type Op } from "@homatic/renderer";
import { Button, HStack, Icon, Text, Toggle, VStack } from "@homatic/sdk";

function capture() {
  const batches: Op[][] = [];
  const r = createRenderer({ commit: (_id, ops) => batches.push(ops) });
  return { r, batches };
}

describe("renderer", () => {
  it("emits one batch for the initial render", () => {
    const { r, batches } = capture();
    r.render(1, <VStack spacing={8}><Text style="title">Hello</Text><Icon name="mdi:x" /></VStack>);
    expect(batches).toHaveLength(1);
    expect(batches[0]).toEqual([
      { op: "root" },
      // Children are created before their parent (React completes bottom-up).
      { op: "create", id: 1, type: "#text", props: { value: "Hello" } },
      { op: "create", id: 2, type: "Text", props: { style: "title" } },
      { op: "append", parent: 2, child: 1 },
      { op: "create", id: 3, type: "Icon", props: { name: "mdi:x" } },
      { op: "create", id: 4, type: "VStack", props: { spacing: 8 } },
      { op: "append", parent: 4, child: 2 },
      { op: "append", parent: 4, child: 3 },
      { op: "append", parent: 0, child: 4 },
    ]);
  });

  it("a prop change is a single update", () => {
    const { r, batches } = capture();
    r.render(1, <Text color="on">a</Text>);
    r.render(1, <Text color="off">a</Text>);
    expect(batches[1]).toEqual([{ op: "update", id: 2, props: { color: "off" } }]);
    r.render(1, <Text>a</Text>);
    expect(batches[2]).toEqual([{ op: "update", id: 2, props: {}, unset: ["color"] }]);
  });

  it("text changes are text ops", () => {
    const { r, batches } = capture();
    r.render(1, <Text>{"a"}</Text>);
    r.render(1, <Text>{"b"}</Text>);
    expect(batches[1]).toEqual([{ op: "text", id: 1, value: "b" }]);
  });

  it("callbacks get stable ids and new closures send no ops", () => {
    const { r, batches } = capture();
    const seen: string[] = [];
    r.render(1, <Button onPress={() => seen.push("one")}>x</Button>);
    expect(batches[0][2]).toEqual({ op: "create", id: 2, type: "Button", props: { onPress: { $cb: 1 } } });
    r.render(1, <Button onPress={() => seen.push("two")}>x</Button>);
    expect(batches).toHaveLength(1);
    r.dispatch(1, 1, {});
    expect(seen).toEqual(["two"]);
  });

  it("callbacks are released on removal and unmount", () => {
    const { r } = capture();
    r.render(1, <VStack><Button onPress={() => {}}>a</Button><Toggle onChange={() => {}} /></VStack>);
    expect(r.callbackCount(1)).toBe(2);
    r.render(1, <VStack><Button onPress={() => {}}>a</Button></VStack>);
    expect(r.callbackCount(1)).toBe(1);
    r.unmount(1);
    expect(r.callbackCount(1)).toBe(0);
  });

  it("state updates from a dispatch commit synchronously", () => {
    const { r, batches } = capture();
    function C() {
      const [n, setN] = useState(0);
      return <HStack><Text>{`n=${n}`}</Text><Button onPress={() => setN(n + 1)}>+</Button></HStack>;
    }
    r.render(1, <C />);
    const btn = batches[0].find((o) => o.op === "create" && o.type === "Button") as unknown as { props: { onPress: { $cb: number } } };
    r.dispatch(1, btn.props.onPress.$cb, {});
    expect(batches.at(-1)).toEqual([{ op: "text", id: 1, value: "n=1" }]);
  });

  it("keeps roots apart", () => {
    const { r, batches } = capture();
    r.render(1, <Text>a</Text>);
    r.render(2, <Text>b</Text>);
    expect(r.roots()).toEqual([1, 2]);
    expect(batches[1][1]).toMatchObject({ op: "create", id: 1, props: { value: "b" } }); // ids are per root
    r.unmount(1);
    expect(r.roots()).toEqual([2]);
  });

  it("reorders with insert", () => {
    const { r, batches } = capture();
    const items = (xs: string[]) => <VStack>{xs.map((x) => <Text key={x}>{x}</Text>)}</VStack>;
    r.render(1, items(["a", "b"]));
    r.render(1, items(["b", "a"]));
    expect(batches[1].some((o) => o.op === "insert" || o.op === "append")).toBe(true);
  });
});
