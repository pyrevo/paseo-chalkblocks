# Paseo Plugin Evaluation for OpenGhost-Style UI

## Executive Summary

OpenGhost ([ANDRETRIPOL/OpenGhost](https://github.com/ANDRETRIPOL/OpenGhost)) stands out for visual explanations beside text: interactive charts, diagrams, math, structured tables, step-by-step code/memory walkthroughs, and image annotations.

Before building a custom Paseo plugin from scratch, **Cycle 1 evaluates existing community plugins** from the [Paseo Plugin Registry](https://paseo.sh/plugins) targeting Paseo `>=0.23.2` on **Desktop/Web (macOS primary)** with a **clean mobile fallback**.

Result of the catalog audit:
- **78% weighted coverage (`7 full, 0 partial, 2 gap / 9`)** with 0 blocking conflicts (1 advisory warning: `code-block-renderer-overlap`) using `recommended-ds-study`.
- **2 genuine OpenGhost gaps** remain with no strong existing Paseo plugin:
  1. `step-by-step-code-viz` (high priority): line-by-line execution walkthrough with variable, stack, and heap inspection.
  2. `image-region-annotation` (medium priority): brush/annotate regions on plots or screenshots and send them back to the agent.

No plugin commands are executed automatically by this repo. All plans are **dry-run** commands for manual evaluation.

## OpenGhost vs Paseo Plugin Capability Matrix

| Capability | Priority | OpenGhost Reference | Catalog Contributors | Status in `recommended-ds-study` |
| --- | --- | --- | --- | --- |
| `side-by-side-visuals` | High | Automatic drawing pane beside chat | `run3134/artifacts` (full*), `zminds/graph-tables` (partial), `genodevelop/refined-chat` (partial) | **Full*** |
| `interactive-charts` | High | Live embedded charts | `zminds/graph-tables` (full), `derdennis1012/genui` (full), `run3134/artifacts` (partial), `moxonbox/paseo-refined` (partial) | **Full** |
| `interactive-tables` | High | Structured data views | `zminds/graph-tables` (full), `derdennis1012/genui` (full) | **Full** |
| `diagrams` | High | Schemes & flowcharts | `custyhs/advanced-markdown` (full), `derdennis1012/genui` (full), `zminds/graph-tables` (partial), `run3134/artifacts` (partial), `lthieu96/chat-polish` (partial) | **Full** |
| `latex-math` | High | Native math rendering | `custyhs/advanced-markdown` (full), `zedrover/ratex-math-render` (full) | **Full** |
| `fast-terminal` | High | Responsive terminal | `aborakati/ghosty-terminal` (full) | **Full** |
| `clean-chat-typography` | Medium | Live custom Markdown & cards | `genodevelop/refined-chat` (full), `lthieu96/chat-polish` (full), `ABorakati/beautiful-chat` (full), `moxonbox/paseo-refined` (partial), `Moyf/paseo-markdown-styler` (partial) | **Full** |
| `step-by-step-code-viz` | High | Line execution, stack, heap arrows | *None found in registry* | **Gap** |
| `image-region-annotation` | Medium | Brush/annotate plot regions | *None found in registry* | **Gap** |

*\*Qualifier on `side-by-side-visuals`: `run3134/artifacts` provides a full side-by-side workspace tab beside chat, but unlike OpenGhost it still relies on agent skills and manual tab/panel switching rather than automatic, tightly synchronized text-to-visual rendering.*

## Plugin Inventory

| ID | Plugin | Slug | Category | Key Paseo APIs | Desktop / Web / Mobile | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `ghosty-terminal` | [Ghosty Terminal](https://paseo.sh/plugins/aborakati/ghosty-terminal) | `aborakati/ghosty-terminal` | `terminal` | `addWorkspacePanel`, `server.handle`, `defineAgentTool` | full / full / fallback | WebGPU/WebGL2 + `libghostty-vt` WASM terminal; resolves sluggish terminal rendering. |
| `graph-tables` | [Graph & Tables](https://paseo.sh/plugins/zminds/graph-tables) | `zminds/graph-tables` | `visual-explanation` | `addCodeBlockRenderer`, `addWorkspacePanel`, `defineAgentTool` | full / full / fallback | Interactive tables, 6 chart types, KPI stats, Gantt, heatmaps, workflow diagrams via synced agent skills. |
| `artifacts` | [Artifacts](https://paseo.sh/plugins/run3134/artifacts) | `run3134/artifacts` | `side-panel` | `addWorkspacePanel`, `server.handle` | full / full / fallback | Dedicated side tab beside chat for HTML/UI designs, Markdown docs, spreadsheets, and slide decks. |
| `genui` | [Generative UI](https://paseo.sh/plugins/derdennis1012/genui) | `derdennis1012/genui` | `visual-explanation` | `addCodeBlockRenderer`, `defineAgentTool` | full / full / fallback | Inline interactive widgets, charts, diagrams, maps, and forms inside the chat timeline. |
| `advanced-markdown` | [Advanced Markdown](https://paseo.sh/plugins/custyhs/advanced-markdown) | `custyhs/advanced-markdown` | `math-markdown` | `addTimelineTransformer`, `addCodeBlockRenderer` | full / full / fallback | LaTeX formulas with zoom/copy viewer, built-in Mermaid diagrams, and wide-table/code scrolling (not sortable/searchable tables). |
| `ratex-math-render` | [RaTeX](https://paseo.sh/plugins/zedrover/ratex-math-render) | `zedrover/ratex-math-render` | `math-markdown` | `addTimelineTransformer`, `addScreen` | full / full / full | Offline WASM LaTeX renderer (no external CDN) plus a TeX scratchpad. |
| `refined-chat` | [Refined Chat](https://paseo.sh/plugins/genodevelop/refined-chat) | `genodevelop/refined-chat` | `chat-ui` | `addTimelineTransformer`, `addTimelineRenderer`, `addWorkspacePanel` | full / full / fallback | Customizable typography, syntax-highlighted code/diffs, typed tool cards, foldable logs, file preview side panel. |
| `paseo-refined` | [Paseo Refined](https://paseo.sh/plugins/moxonbox/paseo-refined) | `moxonbox/paseo-refined` | `layout` | `addWorkspacePanel`, `addComposerItem`, `addHook` | full / full / fallback | Alternative Paseo layout, revised right panel, token saver, quick reply, Gantt scheduler. |
| `chat-polish` | [Chat Polish](https://paseo.sh/plugins/lthieu96/chat-polish) | `lthieu96/chat-polish` | `chat-ui` | `addTimelineTransformer`, `addTheme`, `addSettingsScreen` | full / full / fallback | Quieter timeline, themes, fonts, compact composer, Mermaid support. Conflicts with Refined Chat / Beautiful Chat. |
| `beautiful-chat` | [Beautiful Chat](https://paseo.sh/plugins/ABorakati/beautiful-chat) | `ABorakati/beautiful-chat` | `chat-ui` | `addTimelineTransformer`, `addTimelineRenderer`, `addSettingsScreen` | full / full / fallback | Syntax-highlighted tool cards, animated wait panels, eval cells, OMP-oriented presentation. |
| `markdown-styler` | [Markdown Styler](https://paseo.sh/plugins/Moyf/paseo-markdown-styler) | `Moyf/paseo-markdown-styler` | `chat-ui` | `client/web`, `addSettingsScreen` | full / full / unsupported | CSS stylesheet injection only; ignored cleanly on native mobile apps. |

> [!WARNING]
> Paseo plugins are trusted, unsandboxed code. Review each plugin's source repository before installing it on your daemon, and enable `pluginsEnabled` in Paseo settings only when you explicitly want to run plugins.

> [!NOTE]
> **Why some `addTimelineTransformer` / `addWorkspacePanel` plugins coexist while others conflict**:
> Multiple `addWorkspacePanel` plugins simply register separate tabs alongside chat and do not collide. Similarly, targeted math transformers (`advanced-markdown`, `ratex-math-render`) operate on math expressions/code blocks rather than replacing tool-card chrome, so they can be paired with `refined-chat`. In contrast, `refined-chat`, `chat-polish`, and `beautiful-chat` all take over the full message/tool-card presentation layer and are marked mutually exclusive (`error`).

## Curated Profiles

### 1. `recommended-ds-study` — 78% Coverage (7 full, 0 partial, 2 gap / 9), 0 Blocking Conflicts, 1 Warning

Balanced stack prioritizing side-by-side visuals, interactive data exploration, math/diagrams, fast terminal, and clean chat cards. Advisory warning: `code-block-renderer-overlap` between `advanced-markdown` and `graph-tables` — verify no fenced-language collisions during field testing.

```bash
# Dry-run install commands (generated by: npm run plan)
paseo plugin add aborakati/ghosty-terminal
paseo plugin add zminds/graph-tables
paseo plugin add run3134/artifacts
paseo plugin add custyhs/advanced-markdown
paseo plugin add genodevelop/refined-chat

# Verify actual runtime plugin IDs registered on your daemon
paseo plugin ls

# Rollback (replace IDs below with the exact IDs shown by `paseo plugin ls` if they differ)
paseo plugin remove ghosty-terminal
paseo plugin remove graph-tables
paseo plugin remove artifacts
paseo plugin remove advanced-markdown
paseo plugin remove refined-chat
```

### 2. `generative-ui-maximal` — 72% Coverage (6 full, 1 partial, 2 gap / 9), 0 Conflicts, Mobile Note

Explores rich inline generative UI (`genui`) alongside `artifacts`, offline WASM math (`ratex-math-render`), and non-invasive CSS styling (`markdown-styler`, desktop/web only).

```bash
paseo plugin add aborakati/ghosty-terminal
paseo plugin add derdennis1012/genui
paseo plugin add run3134/artifacts
paseo plugin add zedrover/ratex-math-render
paseo plugin add Moyf/paseo-markdown-styler

# Verify actual daemon IDs before uninstalling with `paseo plugin remove <id>`
paseo plugin ls
```

### 3. `paseo-refined-workflow` — 67% Coverage (5 full, 2 partial, 2 gap / 9), 0 Conflicts

Evaluates `moxonbox/paseo-refined` directly for workspace layout, token saver, quick reply, and Gantt scheduling paired with `ghosty-terminal`, `graph-tables`, `artifacts`, and `ratex-math-render`.

```bash
paseo plugin add aborakati/ghosty-terminal
paseo plugin add moxonbox/paseo-refined
paseo plugin add zminds/graph-tables
paseo plugin add run3134/artifacts
paseo plugin add zedrover/ratex-math-render

# Verify actual daemon IDs before uninstalling with `paseo plugin remove <id>`
paseo plugin ls
```

## Conflict Matrix

| Rule ID | Severity | Plugins | Why They Should Not Be Combined |
| --- | --- | --- | --- |
| `chat-timeline-renderer` | `error` | `refined-chat`, `chat-polish`, `beautiful-chat` | Competing timeline transformers and tool-card overrides duplicate or break message rendering. |
| `latex-renderer` | `error` | `advanced-markdown`, `ratex-math-render` | Duplicate LaTeX interception on assistant messages risks double-rendering or corrupted math. |
| `inline-viz-skill-overlap` | `warning` | `genui`, `graph-tables` | Overlapping agent skill prompts and fenced-block syntax for inline charts/tables. |
| `layout-chrome-overlap` | `warning` | `paseo-refined`, `chat-polish` | Overlapping layout/composer chrome tweaks can crowd compact windows. |
| `mermaid-overlap` | `warning` | `advanced-markdown`, `chat-polish` | Both plugins register Mermaid diagram handling. |
| `style-overlap` | `warning` | `refined-chat`, `chat-polish`, `beautiful-chat`, `markdown-styler` | Injected Markdown CSS rules may clash with custom typography applied by timeline-restyling plugins. |
| `code-block-renderer-overlap` | `warning` | `advanced-markdown`, `genui`, `graph-tables` | Multiple plugins register fenced code-block renderers; verify no language-tag collisions in chat. |

## Field Validation Protocol (Cycle 1 -> Cycle 2 Gate)

After manually testing one of the curated profiles in macOS Paseo (`>=0.23.2`), run these 5 benchmark prompts and record pass/fail notes in `docs/CONTEXT.md`:

1. **Interactive chart + dataset exploration**: Ask an agent to summarize a CSV/JSON dataset with a filterable table and comparison chart (checks `graph-tables` or `genui`).
2. **Side-by-side visual explanation**: Ask an agent to explain gradient descent or a statistical test with text in chat and an interactive HTML/SVG explanation opened in the `artifacts` side panel.
3. **LaTeX + Mermaid derivation**: Ask for a Bayes theorem or PCA derivation combining inline/display LaTeX equations and a Mermaid pipeline diagram (checks `advanced-markdown` or `ratex-math-render`).
4. **Heavy terminal output**: Run a noisy build/log stream inside `ghosty-terminal` and verify scrollback responsiveness and latency.
5. **Mobile / compact fallback**: Open the same workspace on a compact window or mobile client and confirm messages and fallbacks remain readable without crashes.

### Cycle 2 Go / No-Go Criteria

- **Stay on Preset (No Custom Plugin)**: If all 5 benchmarks feel smooth and the 2 OpenGhost gaps (`step-by-step-code-viz`, `image-region-annotation`) are rarely missed.
- **Build Targeted `paseo-openghost` Plugin**: If at least one real friction point fails the benchmarks—specifically:
  - side-by-side visual sync between chat and panel is too manual,
  - line-by-line Python/data-frame/memory visualization is needed for study,
  - plot/screenshot region annotation is needed in daily data science reviews, or
  - existing plugin fragmentation creates reliability issues on Paseo upgrades.
