# Paseo OpenGhost

Paseo OpenGhost renders OpenGhost-inspired visual explanations directly inside Paseo agent chats for data science and study, without modifying Paseo's global UI, sidebar, or layout chrome.

## What it does

The plugin registers five fenced code-block renderers inside Markdown messages:

- `openghost-flow` (alias `og-flow`): frameless inline flow diagrams with highlighted start and end nodes for pipelines, architectures, and step sequences.
- `openghost-chart` (alias `og-chart`): frameless multi-series `line` and `scatter` charts with nice X/Y axis ticks, top legend, and end-of-line value labels, plus `bar` charts, `histogram` distributions, `heatmap` matrices, and `metric` KPI cards with magnitude-aware number formatting and optional `deltaTone`.
- `openghost-table` (alias `og-table`): searchable, sortable data tables with nested scrolling, numeric column summaries, and row detail inspection.
- `openghost-trace` (alias `og-trace`): step-by-step code execution walkthroughs highlighting the active line, changed variables, call stack frames, and output.
- `openghost-explain` (alias `og-explain`): lightweight study cards containing a summary, intuition callout, Unicode-formatted formula with symbol legend, conceptual flow with highlighted start and end nodes, takeaways, and common pitfalls.

Every block provides a toggle between the visual view and raw JSON source. While an agent is still streaming an unclosed fence, a streaming state is shown; if a message ends with an unclosed fence or invalid JSON, the plugin displays a clear error banner alongside the scrollable raw source.

## How it works

Client components are built with React Native primitives (`View`, `Text`, `Pressable`, `ScrollView`, `TextInput`) and host theme tokens so desktop, web, and mobile clients render safely with no DOM APIs. A minimal server hook (`agent.open.before`) appends concise instructions teaching interactive agents when and how to emit the five block formats when the session supports `appendSystemPrompt`, and logs a diagnostic message when a provider does not support it.

## Setup

- Requires Paseo `0.23.2` or newer on both the daemon and app.
- No accounts, tokens, external tools, or third-party services are required.

## Capabilities, data, and limits

- Contributions: five `addCodeBlockRenderer` registrations for the custom fence languages plus one strict `json` fallback renderer on the client, and one `agent.open.before` hook on the server.
- Data access: reads only the fenced block text inside the active message stream. Sends no direct network requests, reads or writes no files, and spawns no processes. In interactive sessions whose provider supports `appendSystemPrompt`, `agent.open.before` appends schema instructions that go to whichever agent provider you selected.
- Permissions: no custom RPCs or daemon-management permissions are registered.
- Limits: visual rendering activates when an agent emits one of the five fenced block languages; background and history sessions do not receive the system prompt addition.
