/**
 * Homatic op protocol, version 1.
 *
 * Every React commit of one card root becomes one batch of ops, sent to the host as JSON.
 * The host applies a batch atomically or rejects it whole (the card then shows an error).
 *
 * Node ids are per root, start at 1, and are never reused. Id 0 is the root container.
 * Function props are replaced by callback references `{"$cb": n}`; the host fires them with
 * `__homatic.dispatch(rootId, n, payload)`. A callback id stays the same for a given node and
 * prop for the node's lifetime, so a new closure on every render does not produce an op.
 */
export const PROTOCOL_VERSION = 1;

/** Root container id: `append`/`insert`/`remove` with `parent: 0` target the card itself. */
export const ROOT_ID = 0;

/** Type of a text node (a string child of `Text` or `Button`). */
export const TEXT_TYPE = "#text";

export type PropValue = null | boolean | number | string | CallbackRef | PropValue[] | { [k: string]: PropValue };
export interface CallbackRef { $cb: number }
export type Props = Record<string, PropValue>;

export type Op =
  /** Clears the tree. First op of the first batch after mount. */
  | { op: "root" }
  | { op: "create"; id: number; type: string; props: Props }
  | { op: "append"; parent: number; child: number }
  | { op: "insert"; parent: number; child: number; before: number }
  /** Detaches `child` and drops it with its whole subtree. */
  | { op: "remove"; parent: number; child: number }
  /** `props` are set, `unset` keys removed; other props keep their value. */
  | { op: "update"; id: number; props: Props; unset?: string[] }
  | { op: "text"; id: number; value: string };

export function isCallbackRef(v: unknown): v is CallbackRef {
  return typeof v === "object" && v !== null && typeof (v as CallbackRef).$cb === "number";
}
