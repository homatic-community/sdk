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
  /** Longest window of `useHistory`/`useStatistics`/`useLogbook`, in days. */
  maxHistoryDays: 31,
  /** Entities (or statistic ids) in one history/statistics/logbook/calendar request. */
  maxHistoryEntities: 16,
  /** Points per entity `useHistory` returns at most (`maxPoints` is capped to this; the host downsamples). */
  maxHistoryPoints: 1000,
  /** Rows per statistic id `useStatistics` returns at most. */
  maxStatisticsRows: 1000,
  /** Entries `useLogbook` returns at most (the newest are kept). */
  maxLogbookEntries: 500,
  /** Longest window of `useCalendarEvents`, in days. */
  maxCalendarDays: 62,
  /** Events `useCalendarEvents` returns at most (the earliest are kept). */
  maxCalendarEvents: 500,
  /** Characters of a template `useTemplate` renders (longer config strings are refused with EINVALID). */
  maxTemplateLength: 4096,
  /** Characters of a rendered template result (longer results are cut). */
  maxTemplateResult: 4096,
  /** Data points (summed `y` values over all series) of one Chart. */
  maxChartPoints: 2000,
  /** Series of one Chart. */
  maxChartSeries: 8,
  /** JSON bytes of a Chart's `series` (2000 points with epoch-ms `x` fit). */
  maxChartBytes: 98304,
  /** Bytes of one Path's `d`. */
  maxPathBytes: 8192,
  /** Options of one Picker. */
  maxPickerOptions: 50,
  /** Bytes of one host-loaded Image (larger ones show the fallback). */
  maxImageBytes: 2097152,
  /** Shortest `useNow` interval, in ms. */
  minNowIntervalMs: 1000,
  /** A single JS job longer than this disables the plugin (watchdog), in ms. */
  watchdogMs: 250,
} as const;
