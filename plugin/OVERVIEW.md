# Paseo Chalkblocks

Paseo Chalkblocks renders reactive, in-chat visual explanations directly inside Paseo agent chats for science and study, without modifying Paseo's global UI, sidebar, or layout chrome.

Inspired by [OpenGhost](https://github.com/ANDRETRIPOL/OpenGhost); this is an independent community plugin for Paseo.

## What it does

The plugin registers six fenced code-block renderers inside Markdown messages:

- `chalk-flow` (aliases `openghost-flow`, `og-flow`): frameless inline flow diagrams with highlighted start and end nodes for pipelines, architectures, and step sequences.
- `chalk-chart` (aliases `openghost-chart`, `og-chart`): frameless multi-series `line` and `scatter` charts with nice X/Y axis ticks, top legend, and end-of-line value labels, plus `bar` charts, `histogram` distributions, `heatmap` matrices, and `metric` KPI cards with magnitude-aware number formatting and optional `deltaTone`.
- `chalk-table` (aliases `openghost-table`, `og-table`): searchable, sortable data tables with nested scrolling, numeric column summaries, and row detail inspection.
- `chalk-trace` (aliases `openghost-trace`, `og-trace`): step-by-step code execution walkthroughs highlighting the active line, changed variables, call stack frames, and output.
- `chalk-explain` (aliases `openghost-explain`, `og-explain`): lightweight study cards containing a summary, intuition callout, Unicode-formatted formula with symbol legend, conceptual flow with highlighted start and end nodes, takeaways, and common pitfalls.
- `chalk-interactive` (aliases `openghost-interactive`, `og-sim`): explorable parameter sandboxes with live parametric curves, marker readout, sliders and steppers, preset pills, dynamic comparison bars, live-evaluated math formulas powered by a safe pure recursive-descent parser (no `eval`), and threshold verdict badges.

Legacy `openghost-*` and `og-*` aliases remain supported permanently so older chats continue rendering unchanged.

Every block provides a toggle between the visual view and raw JSON source. While an agent is still streaming an unclosed fence, a streaming state is shown; if a message ends with an unclosed fence or invalid JSON, the plugin displays a clear error banner alongside the scrollable raw source.

## How it works

Client components are built with React Native primitives (`View`, `Text`, `Pressable`, `ScrollView`, `TextInput`) and native host chrome tokens paired with an appearance-aware, colorblind-safe scientific data palette for charts and heatmaps so desktop, web, and mobile clients render safely with no DOM APIs. A minimal server hook (`agent.open.before`) appends concise instructions teaching interactive agents when and how to emit the six `chalk-*` block formats when the session supports `appendSystemPrompt`, and logs a diagnostic message when a provider does not support it.

## Setup

- Requires Paseo `0.23.2` or newer on both the daemon and app.
- No accounts, tokens, external tools, or third-party services are required.

## Capabilities, data, and limits

- Contributions: six `addCodeBlockRenderer` registrations for the custom fence languages (with permanent compatibility aliases) plus one strict `json` fallback renderer on the client, and one `agent.open.before` hook on the server.
- Data access: reads only the fenced block text inside the active message stream. Sends no direct network requests, reads or writes no files, and spawns no processes. In interactive sessions whose provider supports `appendSystemPrompt`, `agent.open.before` appends schema instructions that go to whichever agent provider you selected.
- Permissions: no custom RPCs or daemon-management permissions are registered.
- Limits: visual rendering activates when an agent emits one of the six fenced block languages (or a strict matching JSON block); background and history sessions do not receive the system prompt addition.
