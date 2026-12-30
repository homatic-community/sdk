import type { ComponentType, ReactNode } from "react";
import { PRIMITIVES, type COLOR_TOKENS, type PrimitiveName } from "./primitives.spec.ts";

type Spec = typeof PRIMITIVES;

/** A theme colour token or `#rrggbb` / `#rrggbbaa`. */
export type ColorValue = (typeof COLOR_TOKENS)[number] | `#${string}`;

/** The TypeScript type of a `data` prop's shape. */
type ShapeType<S> =
  S extends { type: "number"; nullable: true } ? number | null :
  S extends { type: "number" } ? number :
  S extends { type: "string" } ? string :
  S extends { type: "boolean" } ? boolean :
  S extends { type: "color" } ? ColorValue :
  S extends { type: "enum"; values: readonly (infer V)[] } ? V :
  S extends { type: "array"; items: infer I } ? readonly ShapeType<I>[] :
  S extends { type: "object"; properties: infer P; required: readonly (infer R)[] } ?
    { [K in keyof P as K extends R ? K : never]: ShapeType<P[K]> } & { [K in keyof P as K extends R ? never : K]?: ShapeType<P[K]> } :
  S extends { type: "object"; properties: infer P } ? { [K in keyof P]?: ShapeType<P[K]> } :
  never;

type PropType<S> =
  S extends { kind: "number" } ? number :
  S extends { kind: "string" } ? string :
  S extends { kind: "enum"; values: readonly (infer V)[] } ? V :
  S extends { kind: "boolean" } ? boolean :
  S extends { kind: "callback" } ? (payload: never) => void :
  S extends { kind: "color"; extra: readonly (infer E)[] } ? ColorValue | E :
  S extends { kind: "color" } ? ColorValue :
  S extends { kind: "data"; shape: infer D } ? ShapeType<D> :
  never;

export type SwipeDirection = "up" | "down" | "left" | "right";

interface Callbacks {
  Button: { onPress?: () => void };
  Toggle: { onChange?: (event: { value: boolean }) => void };
  Pressable: {
    onPress?: () => void;
    onLongPress?: () => void;
    onDoubleTap?: () => void;
    onTapLocation?: (event: { x: number; y: number }) => void;
  };
  Swipe: { onSwipe?: (event: { direction: SwipeDirection }) => void; onPress?: () => void };
  Pager: { onIndexChange?: (event: { index: number }) => void };
  Slider: { onChange?: (event: { value: number }) => void; onEnd?: (event: { value: number }) => void };
  Picker: { onChange?: (event: { value: string }) => void };
  DatePicker: { onChange?: (event: { value: string }) => void };
  TextField: { onChange?: (event: { value: string }) => void; onSubmit?: (event: { value: string }) => void };
  Chart: { onSelect?: (event: { series: number; index: number }) => void };
  Modal: { onDismiss?: () => void };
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
export const ZStack = primitive("ZStack");
export const ScrollView = primitive("ScrollView");
export const Pressable = primitive("Pressable");
export const Swipe = primitive("Swipe");
export const Pager = primitive("Pager");
export const Slider = primitive("Slider");
export const Picker = primitive("Picker");
export const DatePicker = primitive("DatePicker");
export const TextField = primitive("TextField");
export const Progress = primitive("Progress");
export const Path = primitive("Path");
export const Chart = primitive("Chart");
export const Image = primitive("Image");
export const RadarMap = primitive("RadarMap");
export const Modal = primitive("Modal");
export const ChildCard = primitive("ChildCard");

export type VStackProps = PrimitiveProps<"VStack">;
export type HStackProps = PrimitiveProps<"HStack">;
export type TextProps = PrimitiveProps<"Text">;
export type IconProps = PrimitiveProps<"Icon">;
export type ButtonProps = PrimitiveProps<"Button">;
export type ToggleProps = PrimitiveProps<"Toggle">;
export type SpacerProps = PrimitiveProps<"Spacer">;
export type ZStackProps = PrimitiveProps<"ZStack">;
export type ScrollViewProps = PrimitiveProps<"ScrollView">;
export type PressableProps = PrimitiveProps<"Pressable">;
export type SwipeProps = PrimitiveProps<"Swipe">;
export type PagerProps = PrimitiveProps<"Pager">;
export type SliderProps = PrimitiveProps<"Slider">;
export type PickerProps = PrimitiveProps<"Picker">;
export type DatePickerProps = PrimitiveProps<"DatePicker">;
export type TextFieldProps = PrimitiveProps<"TextField">;
export type ProgressProps = PrimitiveProps<"Progress">;
export type PathProps = PrimitiveProps<"Path">;
export type ChartProps = PrimitiveProps<"Chart">;
export type ImageProps = PrimitiveProps<"Image">;
export type RadarMapProps = PrimitiveProps<"RadarMap">;
/** One entry of `RadarMap.markers`. */
export type RadarMarker = NonNullable<RadarMapProps["markers"]>[number];
export type ModalProps = PrimitiveProps<"Modal">;
export type ChildCardProps = PrimitiveProps<"ChildCard">;
/** One entry of `Chart.series`. */
export type ChartSeries = NonNullable<ChartProps["series"]>[number];
/** One entry of `Picker.options`. */
export type PickerOption = NonNullable<PickerProps["options"]>[number];
