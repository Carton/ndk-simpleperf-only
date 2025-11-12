# ndk-simpleperf-only

A streamlined version of simpleperf report functionality extracted from Android NDK r29. This project focuses on simpleperf's performance reporting and visualization capabilities, removing unnecessary components and adding two key features to support integration with other web applications.

## Project Background

This project is based on the simpleperf tool from Android NDK r29, but only retains functionality related to performance reporting. The main goal is to provide a lightweight simpleperf HTML report generator that supports:

1. **Normalized data display**: Convert event counts to a more readable format (kilo events/s)
2. **URL parameter navigation**: Support direct navigation to specified processes, threads, and functions via URL parameters

This enables other web applications to easily integrate simpleperf's flamegraph visualization capabilities.

## Key Features

### 1. Normalization Support

Enable normalization via the URL parameter `?norm` to convert event counts to **kilo events/s** (thousand events per second) format, making it easier to compare performance data across different durations.

**Normalization Duration Calculation Priority:**

1. **Primary method**: Automatically calculate duration from clock events (cpu-clock or task-clock)
   - Formula: `duration = eventCount / 1000000.0` (converts nanoseconds to seconds)
   - Clock events are identified by checking if event name includes `'task-clock'` or `'cpu-clock'`
   - This method is preferred because it provides accurate duration based on actual profiling time

2. **Fallback method**: Parse duration from the `--duration` parameter in the record command line

**Normalization Formula:**
```
kiloEventsPerSecond = (eventCount / 1000.0) / duration
result = Math.round(kiloEventsPerSecond).toLocaleString()
```

**Display Changes:**
- Event type names are suffixed with `' (kilo events/s)'` when normalization is enabled
- All event counts throughout the UI (charts, tables, flamegraphs) are displayed in kilo events/s
- The normalization option is available in the Sample Table weight selector dropdown

**Example:**
```
report.html?norm
```

### 2. URL Parameter Navigation (PID/TID Query)

Support direct navigation to specific processes, threads, and functions via URL parameters, facilitating integration with other web applications.

**Supported Parameters:**
- `pid`: Process ID (optional, can be used alone or with tid)
- `tid`: Thread ID (optional, can be used alone or with pid)
- `function`: Function name (optional, supports partial matching)

**Navigation Behavior:**

1. **Thread Lookup** (`findThreadByPidTid`):
   - Searches through all event types and processes
   - If `pid` is specified, filters processes by PID
   - If `tid` is specified, filters threads by TID
   - Both parameters are optional - you can specify only pid, only tid, or both
   - Returns the first matching thread with associated event info and process info

2. **Function Selection**:
   - **If `function` parameter is provided** (`findFunctionByNameInThread`):
     - Performs bidirectional substring matching: function name includes parameter OR parameter includes function name
     - Searches through all libraries and functions in the thread
     - If not found, falls back to showing the hottest function in that thread
   - **If `function` parameter is not provided** (`findHotFunctionInThread`):
     - Finds the function with the highest subtree event count (`func.c[2]`)
     - Subtree event count includes the function itself plus all its callees
     - This ensures the most significant performance hotspot is displayed

3. **Function Display**:
   - Uses `FunctionTab.showFunction()` static method to display function details
   - Creates a new "Function" tab if it doesn't exist
   - Shows callgraph, reverse callgraph, annotated source code, and disassembly (if available)
   - Navigation happens asynchronously during page load (at 60% progress)

**Function Data Structure:**
Each function object contains:
- `func.c[0]`: Sample count (number of samples)
- `func.c[1]`: Self event count (events in this function only)
- `func.c[2]`: Subtree event count (events in this function + all callees)

**Examples:**
```
# Navigate to process 1234, thread 5678, showing the hottest function
report.html?pid=1234&tid=5678

# Navigate to a specific function (partial name matching)
report.html?pid=1234&tid=5678&function=main

# Navigate using only tid (searches all processes)
report.html?tid=5678

# Combine normalization and URL navigation
report.html?norm&pid=1234&tid=5678&function=processData
```

## Technical Implementation Details

### Normalization Implementation

Normalization functionality is implemented in `report_html.js`:

**Key Functions:**

1. **`parseNormalizationParameters()`**:
   - Checks URL parameters using `URLSearchParams`
   - Sets `gNormalizationEnabled = true` if `norm` parameter exists
   - Called during `initGlobalObjects()`

2. **`calculateNormalizationDuration()`**:
   - Iterates through `gSampleInfo` array to find clock events
   - Uses `isClockEvent(eventInfo)` to identify clock events
   - Calculates duration: `eventCount / 1000000.0` (nanoseconds to seconds)
   - Falls back to `parseDurationFromCmdline()` if no clock events found
   - Disables normalization if no duration source is available

3. **`parseDurationFromCmdline()`**:
   - Extracts duration from `gRecordInfo.recordCmdline` using regex
   - Pattern: `/--duration\s+(\d+(?:\.\d+)?)/`
   - Supports both integer and decimal duration values

4. **`getNormalizedEventCount(eventCount)`**:
   - Formula: `(eventCount / 1000.0) / gNormalizationDuration`
   - Rounds result using `Math.round()`
   - Formats with `toLocaleString()` for thousands separators
   - Returns original count if normalization is disabled

5. **`getNormalizedEventTypeName(eventName)`**:
   - Appends `' (kilo events/s)'` suffix when normalization is enabled
   - Used in event type tabs and chart titles

6. **`createSampleWeightFunction(eventInfo)`**:
   - Creates a function that converts event counts to display strings
   - When normalization is enabled, returns `getNormalizedEventCount`
   - Otherwise, uses original logic (ms for clock events, locale string for others)

**Global Variables:**
- `gNormalizationEnabled`: Boolean flag indicating if normalization is active
- `gNormalizationDuration`: Duration in seconds (default: 1.0)

**Integration Points:**
- `ChartView`: Uses normalized event type names and sample weights
- `SampleTableWeightSelectorView`: Adds "Show kilo events/s" option when normalization enabled
- `FlameGraphView`: Displays normalized counts in tooltips and titles
- `SampleWeightSelectorView`: Supports normalized count option for flamegraphs

### URL Parameter Navigation Implementation

URL parameter navigation functionality includes:

**Key Functions:**

1. **`parseUrlParameters()`**:
   - Uses `URLSearchParams(window.location.search)` to parse query string
   - Returns object with `pid`, `tid`, and `functionName` properties
   - All parameters are optional strings (can be null)

2. **`findThreadByPidTid(pid, tid)`**:
   - Iterates through all event types in `gSampleInfo`
   - For each event type, iterates through all processes
   - Filters by PID if provided (string comparison after conversion)
   - Filters by TID if provided (string comparison after conversion)
   - Returns first match with structure: `{eventInfo, processInfo, threadInfo}`
   - Returns `null` if no match found

3. **`findHotFunctionInThread(threadInfo)`**:
   - Iterates through all libraries (`threadInfo.libs`)
   - For each library, iterates through all functions
   - Compares `func.c[2]` (subtree event count) to find maximum
   - Returns `{lib, func}` object with hottest function
   - Returns `null` if thread has no functions

4. **`findFunctionByNameInThread(threadInfo, functionName)`**:
   - Performs bidirectional substring matching:
     - `funcName.includes(functionName)` OR
     - `functionName.includes(funcName)`
   - Case-sensitive matching
   - Returns first match found
   - Returns `null` if no match found

5. **`handleUrlParameterNavigation()`**:
   - Returns a Promise for asynchronous execution
   - Called during page load at 60% progress (after tabs are created)
   - If no pid/tid provided, resolves immediately (default behavior)
   - Finds thread, then function, then calls `FunctionTab.showFunction()`
   - Includes error handling with console warnings
   - Uses 100ms delay to ensure function tab is fully rendered

**FunctionTab Integration:**

- `FunctionTab.showFunction()` is a static method that:
  - Creates or finds the "Function" tab
  - Activates the tab asynchronously
  - Calls `setFunction()` to display function details
  - Shows callgraph, reverse callgraph, source code, and disassembly

## License

This project is based on simpleperf from Android Open Source Project (AOSP), licensed under Apache License 2.0.

## References

- [Simpleperf Official Documentation](https://android.googlesource.com/platform/system/extras/+/main/simpleperf/doc/README.md)
- [View Profile Guide](simpleperf/doc/view_the_profile.md)
