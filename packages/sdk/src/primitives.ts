import type { ComponentType, ReactNode } from "react";
import { PRIMITIVES, type PrimitiveName } from "./primitives.spec.ts";

type Spec = typeof PRIMITIVES;
type PropType<S> =
  S extends { kind: "number" } ? number :
  S extends { kind: "string" } ? string :
  S extends { kind: "enum"; values: readonly (infer V)[] } ? V :
  S extends { kind: "boolean" } ? boolean :
  S extends { kind: "callback" } ? (payload: never) => void :
  never;

interface Callbacks {
  Button: { onPress?: () => void };
  Toggle: { onChange?: (event: { value: boolean }) => void };
}

type ChildrenOf<N extends PrimitiveName> =
  Spec[N]["children"] extends "none" ? { children?: never } :
  Spec[N]["children"] extends "text" ? { children?: string | number | (string | number)[] } :
  { children?: ReactNode };

export type PrimitiveProps<N extends PrimitiveName> =
  Omit<{ [K in keyof Spec[N]["props"]]?: PropType<Spec[N]["props"][K]> }, keyof (N extends keyof Callbacks ? Callbacks[N] : object)>
  & (N extends keyof Callbacks ? Callbacks[N] : object)
  & ChildrenOf<N>
  & { key?: string | number };

// A primitive is a host component named by its type string; the app renders it natively.
function primitive<N extends PrimitiveName>(name: N) { return name as unknown as ComponentType<PrimitiveProps<N>>; }

export const VStack = primitive("VStack");
export const HStack = primitive("HStack");
export const Text = primitive("Text");
export const Icon = primitive("Icon");
export const Button = primitive("Button");
export const Toggle = primitive("Toggle");
export const Spacer = primitive("Spacer");

export type VStackProps = PrimitiveProps<"VStack">;
export type HStackProps = PrimitiveProps<"HStack">;
export type TextProps = PrimitiveProps<"Text">;
export type IconProps = PrimitiveProps<"Icon">;
export type ButtonProps = PrimitiveProps<"Button">;
export type ToggleProps = PrimitiveProps<"Toggle">;
export type SpacerProps = PrimitiveProps<"Spacer">;
