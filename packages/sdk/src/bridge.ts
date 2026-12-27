/** JSON values crossing the bridge. */
export type JSONValue = null | boolean | number | string | JSONValue[] | { [k: string]: JSONValue };

/** What a plugin can ask the host for. Every request is checked against the card's permissions. */
export type RequestKind =
  /** `{domain, service, data?, target?, returnResponse?}` → `null`, or `{response}` with `returnResponse` (0.2.1) */
  | "service"
  /** `{key, value}` (value `null` deletes) → `null` */
  | "storage.set"
  /** `{profile, message}` → the WS result, filtered by the profile */
  | "ws"
  /** `{profile, eventType}` → `{subscription}`; events arrive via `RootStore.emit` */
  | "subscribe"
  /** `{subscription}` → `null` */
  | "unsubscribe"
  /** `{profile, method, path, body}` → the JSON response, filtered by the profile */
  | "rest"
  /** `{entity_ids, hours | start+end (epoch ms), attribute?, maxPoints?}` → `{[id]: HistoryPoint[]}` (needs `permissions.history`) */
  | "history"
  /** `{statistic_ids, period, hours | start+end, types?}` → `{[id]: StatisticsRow[]}` (needs `permissions.history`) */
  | "statistics"
  /** `{entity_ids, hours | start+end}` → `LogbookEntry[]`, oldest first (needs `permissions.history`) */
  | "logbook"
  /** `{entity_id, type}` → `{subscription}`; `ForecastItem[]` arrive as events, the first one right away */
  | "forecast"
  /** `{configPath, variables?}` → `{subscription}`; `{result}` or `{error}` arrive as events (needs `permissions.templates`) */
  | "template"
  /** `{configPath}` → `{match, isAdmin}`: which config entry names the signed-in user */
  | "user.match"
  /** `{entity_ids, days | start+end}` → `CalendarEvent[]` sorted by start (calendar is a sensitive domain) */
  | "calendar"
  /** `{action, entity_id?}` → `null`; a Lovelace action config, checked like the app's own tap actions */
  | "action"
  /** `{}` → `{areas: Area[], floors: Floor[]}`, only areas holding a readable entity */
  | "areas"
  /** `{configPath}` → `DeviceInfo` of the device id at that config path, only its readable entities (needs `entities.devices`, 0.2.4) */
  | "device";

/**
 * The plugin's only way out of its sandbox. In the app it is backed by the frozen `__host` object;
 * in tests by `@homatic/testing`'s mock. Requests reject with a `HomaticError`.
 */
export interface HostBridge {
  request(rootId: number, kind: RequestKind, payload: JSONValue): Promise<JSONValue>;
  log(level: "debug" | "info" | "warn" | "error", message: string): void;
}

export type ErrorCode =
  /** Not allowed by the plugin's permissions (or the card's config). */
  | "EDENIED"
  /** Home Assistant rejected the call or it failed in transit. */
  | "EFAILED"
  /** Malformed request (wrong types, too large). */
  | "EINVALID"
  /** A rate, count or size limit was hit. */
  | "ELIMIT"
  /** Not connected, or the plugin is being shut down. */
  | "EUNAVAILABLE";

export class HomaticError extends Error {
  readonly code: ErrorCode;
  constructor(code: ErrorCode, message?: string) {
    super(message ?? code);
    this.code = code;
    this.name = "HomaticError";
  }
}

export function toHomaticError(e: unknown): HomaticError {
  if (e instanceof HomaticError) return e;
  const code = typeof e === "string" ? e : (e as { code?: string })?.code;
  const known: ErrorCode[] = ["EDENIED", "EFAILED", "EINVALID", "ELIMIT", "EUNAVAILABLE"];
  return new HomaticError(known.includes(code as ErrorCode) ? (code as ErrorCode) : "EFAILED");
}
