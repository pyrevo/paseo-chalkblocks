# Paseo Chalkblocks

**A marimo-style reactive notebook cell, inside your Paseo chat.**

When you ask an agent to explain something scientific, text alone is a poor teacher. Chalkblocks lets the agent answer with visual blocks you can actually explore: move a slider and the curve, the bars, the outputs, and the verdict update together, live, in place. Reactive like a notebook, safe like a document: no kernel, no code execution, no network, file, or shell access. The agent writes structured JSON; the plugin renders it as something you can poke at.

Built for scientists and students who learn with agents, across fields: statistics, physics, chemistry, engineering, economics, computer science.

## What you get

Six renderers, emitted by the agent as fenced blocks in its Markdown answers:

- **Interactive** (`chalk-interactive`): explorable parameter sandboxes. Sliders, steppers, and preset pills drive live parametric curves with a marker readout, dynamic comparison bars, live-evaluated formulas (safe parser, zero `eval`), and threshold verdict badges. This is the one that makes a concept click: drag the temperature, watch the sigmoid sharpen.
- **Explain** (`chalk-explain`): study cards with a summary, an intuition callout, a Unicode-formatted formula with a symbol legend, takeaways, and common pitfalls.
- **Chart** (`chalk-chart`): line, scatter, bar, histogram, heatmap, and metric cards, with optional threshold reference lines, scatter point annotations (enabling volcano and effect-size vs significance plots), and error bars or confidence bands (`error` / `ciLow`–`ciHigh`), plus a host-independent 6-series colorblind-safe scientific palette that assigns stable colors per series and stays vivid on any host theme, including monochrome ones.
- **Flow** (`chalk-flow`): inline flow diagrams with highlighted start and end nodes, for pipelines, architectures, and step sequences.
- **Table** (`chalk-table`): searchable, sortable data tables with numeric summaries and row detail inspection.
- **Trace** (`chalk-trace`): step-by-step code execution walkthroughs with the active line, changed variables, call stack, and output.

Every block has a Visual/Source toggle showing the raw JSON, and malformed or still-streaming blocks degrade to a clear error banner plus the scrollable source instead of breaking the chat.

## Why it is safe

- Zero third-party runtime dependencies; pure React Native UI, no DOM APIs, so desktop, web, iOS, and Android render identically.
- No network requests, no file reads or writes, no processes, no custom RPCs or daemon permissions. The plugin only reads the fenced block text inside the message.
- A minimal server hook teaches interactive agents when and how to emit the six block formats. Background and history sessions do not receive that prompt addition.

## Setup

Requires Paseo 0.23.2 or newer on both daemon and app. No accounts, tokens, external tools, or third-party services.

Legacy `openghost-*` and `og-*` fence aliases remain supported permanently, so older chats keep rendering unchanged.

Inspired by [OpenGhost](https://github.com/ANDRETRIPOL/OpenGhost); this is an independent community plugin for Paseo, not affiliated with the OpenGhost project.
