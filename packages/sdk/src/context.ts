import { createContext, useContext } from "react";
import type { HostBridge } from "./bridge.ts";
import type { RootStore } from "./store.ts";

export interface HomaticRoot {
  rootId: number;
  bridge: HostBridge;
  store: RootStore;
}

export const RootContext = createContext<HomaticRoot | null>(null);

export function useRoot(): HomaticRoot {
  const r = useContext(RootContext);
  if (!r) throw new Error("Homatic hooks only work inside a plugin card (no RootContext).");
  return r;
}
