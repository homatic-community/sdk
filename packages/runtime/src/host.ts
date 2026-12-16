/** The native bridge the app installs (frozen) before the prelude runs. Every argument is checked again in Swift. */
export interface NativeHost {
  commit(rootId: number, ops: string): void;
  request(rootId: number, reqId: number, kind: string, payload: string): void;
  setTimeout(timerId: number, ms: number): void;
  clearTimeout(timerId: number): void;
  log(level: string, message: string): void;
}

const g = globalThis as unknown as { __host?: NativeHost };

/** Captured once: plugin code can't swap it (the app also freezes `__host`). */
export const host: NativeHost = g.__host ?? {
  // Outside the app (a plain JS engine): nothing goes anywhere.
  commit() {}, request() {}, setTimeout() {}, clearTimeout() {}, log() {},
};
