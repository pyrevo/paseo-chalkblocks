# Paseo OpenGhost

Paseo OpenGhost renders OpenGhost-inspired visual explanations directly inside Paseo agent chats for data science and study, without modifying Paseo's global UI, sidebar, or layout chrome.

## What it does

The plugin registers four fenced code-block renderers inside Markdown messages:

- `openghost-chart` (alias `og-chart`): interactive bar, line, scatter, and metric cards with tap-to-inspect values and scale labels.
- `openghost-table` (alias `og-table`): searchable, sortable data tables with horizontal scrolling, numeric column summaries, and row detail inspection.
- `openghost-trace` (alias `og-trace`): step-by-step code execution walkthroughs highlighting the active line, changed variables, call stack frames, and output.
- `openghost-explain` (alias `og-explain`): structured study cards containing a summary, intuition callout, formula with symbol legend, conceptual flow, takeaways, and common pitfalls.

Every block provides a toggle between the visual view and raw JSON source. While an agent is still streaming an unclosed fence, a streaming state is shown; if a block contains invalid JSON or schema errors, the plugin displays a clear error banner alongside the raw source.

## How it works

Client components are built with React Native primitives (`View`, `Text`, `Pressable`, `ScrollView`, `TextInput`) and host theme tokens so desktop, web, and mobile clients render safely with no DOM APIs. A minimal server hook (`agent.open.before`) appends concise instructions teaching interactive agents the four block formats when the session supports `appendSystemPrompt`.

## Setup

- Requires Paseo `0.23.2` or newer on both the daemon and app.
- No accounts, tokens, external tools, or third-party services are required.

## Capabilities, data, and limits

- Contributions: four `addCodeBlockRenderer` registrations on the client and one `agent.open.before` hook on the server.
- Data access: reads only the fenced block text inside the active message stream. Sends no data over the network, reads or writes no files, and spawns no processes.
- Permissions: no custom RPCs or daemon-management permissions are registered.
- Limits: visual rendering activates when an agent emits one of the four fenced block languages; background agent sessions do not receive the system prompt addition.
