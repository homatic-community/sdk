# Limits

> **Status:** experimental · Available since: SDK 0.1

The app enforces these limits; they're also exported as `LIMITS` from `@homatic/sdk`. Exceeding a render limit
shows the card's error state. Exceeding a request limit rejects the request with `ELIMIT`.

<!-- generated:limits -->
<!-- Do not edit: npm run docs:gen -->

| Limit | Value | Meaning |
| --- | --- | --- |
| `maxNodes` | 500 | Nodes in one card's tree. |
| `maxOpsPerBatch` | 2000 | Ops in one commit batch. |
| `maxPropBytes` | 2048 | JSON bytes of one node's props. |
| `maxTextLength` | 1000 | Characters of one text node (longer text is cut). |
| `maxDepth` | 32 | Nesting depth. |
| `maxBatchBytes` | 262144 | Bytes of one commit batch's JSON. |
| `maxTimers` | 256 | Pending timers per plugin. |
| `maxRequestsPerSecond` | 10 | Requests per card per second (burst 20). |
| `maxSubscriptions` | 8 | Live subscriptions per card. |
| `maxRequestBytes` | 16384 | Bytes of one request payload. |
| `maxBundleBytes` | 262144 | Bytes of plugin.bundle.js. |
| `maxPackageBytes` | 1048576 | Bytes of the packed plugin.tgz. |
| `maxHistoryDays` | 31 | Longest window of `useHistory`/`useStatistics`/`useLogbook`, in days. |
| `maxHistoryEntities` | 16 | Entities (or statistic ids) in one history/statistics/logbook/calendar request. |
| `maxHistoryPoints` | 1000 | Points per entity `useHistory` returns at most (`maxPoints` is capped to this; the host downsamples). |
| `maxStatisticsRows` | 1000 | Rows per statistic id `useStatistics` returns at most. |
| `maxLogbookEntries` | 500 | Entries `useLogbook` returns at most (the newest are kept). |
| `maxCalendarDays` | 62 | Longest window of `useCalendarEvents`, in days. |
| `maxCalendarEvents` | 500 | Events `useCalendarEvents` returns at most (the earliest are kept). |
| `maxTemplateLength` | 4096 | Characters of a template `useTemplate` renders (longer config strings are refused with EINVALID). |
| `maxTemplateResult` | 4096 | Characters of a rendered template result (longer results are cut). |
| `maxChartPoints` | 2000 | Data points (summed `y` values over all series) of one Chart. |
| `maxChartSeries` | 8 | Series of one Chart. |
| `maxChartBytes` | 98304 | JSON bytes of a Chart's `series` (2000 points with epoch-ms `x` fit). |
| `maxPathBytes` | 8192 | Bytes of one Path's `d`. |
| `maxPickerOptions` | 50 | Options of one Picker. |
| `maxImageBytes` | 2097152 | Bytes of one host-loaded Image (larger ones show the fallback). |
| `minNowIntervalMs` | 1000 | Shortest `useNow` interval, in ms. |
| `watchdogMs` | 250 | A single JS job longer than this disables the plugin (watchdog), in ms. |

<!-- /generated -->

## Primitive limits

`data` props (`Chart.series`, `Picker.options`, `Path.d`, …) have their own byte cap instead of `maxPropBytes`
(see [primitives](primitives.md)): a `Chart` takes at most `maxChartSeries` series, `maxChartPoints` points in total
and `maxChartBytes` of JSON; `Path.d` at most `maxPathBytes`; a `Picker` at most `maxPickerOptions` options.
A host-loaded `Image` over `maxImageBytes` shows the fallback instead.

## Watchdog

All plugins share one JS thread. If one JS task (a render, an effect, a callback, a timer) runs longer than
`watchdogMs`, the app abandons your plugin's context, shows "This card stopped responding and was turned off"
on its cards, and keeps it off until the app restarts. After three such incidents in one session, all plugins
are turned off until restart.

Avoid long synchronous loops, huge re-renders and heavy parsing. Split work with `setTimeout`.

## Memory

JavaScriptCore can't cap or measure a single context's memory. On a memory warning the app tears down the
contexts of plugins with no visible cards (they restart when a card shows again). A per-plugin memory budget
is **planned**. Until then a plugin that allocates without bound can get the whole app killed by iOS, so
reviewers reject unbounded caches and buffers. Keep state small.
