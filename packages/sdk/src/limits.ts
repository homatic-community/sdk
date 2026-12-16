/** Hard limits the app enforces; exceeding one shows the card's error state (or rejects with ELIMIT). */
export const LIMITS = {
  /** Nodes in one card's tree. */
  maxNodes: 500,
  /** Ops in one commit batch. */
  maxOpsPerBatch: 2000,
  /** JSON bytes of one node's props. */
  maxPropBytes: 2048,
  /** Characters of one text node (longer text is cut). */
  maxTextLength: 1000,
  /** Nesting depth. */
  maxDepth: 32,
  /** Bytes of one commit batch's JSON. */
  maxBatchBytes: 262144,
  /** Pending timers per plugin. */
  maxTimers: 256,
  /** Requests per card per second (burst 20). */
  maxRequestsPerSecond: 10,
  /** Live subscriptions per card. */
  maxSubscriptions: 8,
  /** Bytes of one request payload. */
  maxRequestBytes: 16384,
  /** Bytes of plugin.bundle.js. */
  maxBundleBytes: 262144,
  /** Bytes of the packed plugin.tgz. */
  maxPackageBytes: 1048576,
  /** A single JS job longer than this disables the plugin (watchdog), in ms. */
  watchdogMs: 250,
} as const;
