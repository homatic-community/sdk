// For @homatic/runtime and @homatic/testing only; not part of the plugin API.
export { RootContext, type HomaticRoot } from "./context.ts";
export { RootStore, SharedStorage, type StatePatch } from "./store.ts";
export { HomaticError, toHomaticError } from "./bridge.ts";
export { PRIMITIVES, PLANNED_PRIMITIVES, COLOR_TOKENS, type PrimitiveSpec } from "./primitives.spec.ts";
