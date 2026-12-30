# Paseo Plugin Evaluation for OpenGhost-Style In-Chat Rendering

## Executive Summary & Scope

OpenGhost ([ANDRETRIPOL/OpenGhost](https://github.com/ANDRETRIPOL/OpenGhost)) stands out for visual explanations directly alongside text: interactive charts, diagrams, math, structured tables, step-by-step code/memory walkthroughs, and image annotations.

**Scope constraint (Cycle 1)**: This repository focuses **strictly on in-chat agent rendering**—Markdown, LaTeX, charts, diagrams, interactive tables, and readable tool/reasoning cards—**without modifying Paseo's global UI, sidebar, or layout chrome**. That constraint is enforced automatically by `modifiesPaseoChrome` in `validateCatalog` and `buildInstallPlan`.

**Mobile target (simplified fallback)**: Desktop and web (macOS/Linux/Windows) receive rich interactive visuals via `client/web.ts` (DOM/Canvas/SVG). On iOS and Android, **a clean simplified fallback is sufficient**—no separate mobile app rewrite is needed, and plugins degrade gracefully to readable text/cards without crashing (except CSS-only `markdown-styler`, which is cleanly ignored on native mobile).

Result of the catalog audit:
- **75% weighted coverage (`6 full, 0 partial, 2 gap / 8`)** with 0 blocking conflicts (1 advisory warning: `code-block-renderer-overlap`) using `recommended-ds-chat`.
- **2 genuine OpenGhost gaps** remain with no strong existing Paseo plugin:
  1. `step-by-step-code-viz` (high priority): line-by-line execution walkthrough with variable, stack, and heap inspection.
  2. `image-region-annotation` (medium priority): brush/annotate regions on plots or screenshots and send them back to the agent.

No plugin commands are executed automatically by this repo. All plans are **dry-run** commands for manual evaluation.

## OpenGhost vs Paseo Plugin Capability Matrix

| Capability | Priority | OpenGhost Reference | Catalog Contributors | Status in `recommended-ds-chat` |
| --- | --- | --- | --- | --- |
| `side-by-side-visuals` | High | Automatic drawing pane beside chat | `run3134/artifacts` (full*), `zminds/graph-tables` (partial), `genodevelop/refined-chat` (partial) | **Full*** |
| `interactive-charts` | High | Live embedded charts | `zminds/graph-tables` (full), `derdennis1012/genui` (full), `run3134/artifacts` (partial), `moxonbox/paseo-refined` (partial, excluded) | **Full** |
| `interactive-tables` | High | Structured data views | `zminds/graph-tables` (full), `derdennis1012/genui` (full) | **Full** |
| `diagrams` | High | Schemes & flowcharts | `custyhs/advanced-markdown` (full), `derdennis1012/genui` (full), `zminds/graph-tables` (partial), `run3134/artifacts` (partial), `lthieu96/chat-polish` (partial) | **Full** |
| `latex-math` | High | Native math rendering | `custyhs/advanced-markdown` (full), `zedrover/ratex-math-render` (full) | **Full** |
| `clean-chat-typography` | High | Live custom Markdown & cards | `genodevelop/refined-chat` (full), `lthieu96/chat-polish` (full), `ABorakati/beautiful-chat` (full), `moxonbox/paseo-refined` (partial, excluded), `Moyf/paseo-markdown-styler` (partial) | **Full** |
| `step-by-step-code-viz` | High | Line execution, stack, heap arrows | *None found in registry* | **Gap** |
| `image-region-annotation` | Medium | Brush/annotate plot regions | *None found in registry* | **Gap** |

*\*Qualifier on `side-by-side-visuals`: `run3134/artifacts` provides an optional tab beside chat without redesigning Paseo's shell, but unlike OpenGhost it relies on agent skills and manual tab switching rather than automatic synchronized text-to-visual rendering.*

## Plugin Inventory

| ID | Plugin | Slug | Category | Modifies Chrome | Key Paseo APIs | Desktop / Web / Mobile | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `graph-tables` | [Graph & Tables](https://paseo.sh/plugins/zminds/graph-tables) | `zminds/graph-tables` | `visual-explanation` | No | `addCodeBlockRenderer`, `addWorkspacePanel`, `defineAgentTool` | full / full / fallback | Interactive tables, 6 chart types, KPI stats, Gantt, heatmaps, workflow diagrams via synced agent skills. |
| `artifacts` | [Artifacts](https://paseo.sh/plugins/run3134/artifacts) | `run3134/artifacts` | `side-panel` | No | `addWorkspacePanel`, `server.handle` | full / full / fallback | Optional side tab beside chat for HTML/UI designs, Markdown docs, spreadsheets, and slide decks. |
| `genui` | [Generative UI](https://paseo.sh/plugins/derdennis1012/genui) | `derdennis1012/genui` | `visual-explanation` | No | `addCodeBlockRenderer`, `defineAgentTool` | full / full / fallback | Inline interactive widgets, charts, diagrams, maps, and forms inside the chat timeline. |
| `advanced-markdown` | [Advanced Markdown](https://paseo.sh/plugins/custyhs/advanced-markdown) | `custyhs/advanced-markdown` | `math-markdown` | No | `addTimelineTransformer`, `addCodeBlockRenderer` | full / full / fallback | LaTeX formulas with zoom/copy viewer, built-in Mermaid diagrams, and wide-table/code scrolling. |
| `ratex-math-render` | [RaTeX](https://paseo.sh/plugins/zedrover/ratex-math-render) | `zedrover/ratex-math-render` | `math-markdown` | No | `addTimelineTransformer`, `addScreen` | full / full / full | Offline WASM LaTeX renderer with identical rendering across desktop, web, and mobile. |
| `refined-chat` | [Refined Chat](https://paseo.sh/plugins/genodevelop/refined-chat) | `genodevelop/refined-chat` | `chat-ui` | No | `addTimelineTransformer`, `addTimelineRenderer`, `addWorkspacePanel` | full / full / fallback | Customizable typography, syntax-highlighted code/diffs, typed tool cards, foldable logs, file preview side panel. |
| `paseo-refined` | [Paseo Refined](https://paseo.sh/plugins/moxonbox/paseo-refined) | `moxonbox/paseo-refined` | `layout` | **Yes (excluded)** | `addWorkspacePanel`, `addComposerItem`, `addHook` | full / full / fallback | Excluded from all curated profiles because it modifies Paseo's global layout chrome. |
| `chat-polish` | [Chat Polish](https://paseo.sh/plugins/lthieu96/chat-polish) | `lthieu96/chat-polish` | `chat-ui` | No | `addTimelineTransformer`, `addTheme`, `addSettingsScreen` | full / full / fallback | Quieter timeline, themes, fonts, compact composer, Mermaid support. Conflicts with Refined Chat / Beautiful Chat. |
| `beautiful-chat` | [Beautiful Chat](https://paseo.sh/plugins/ABorakati/beautiful-chat) | `ABorakati/beautiful-chat` | `chat-ui` | No | `addTimelineTransformer`, `addTimelineRenderer`, `addSettingsScreen` | full / full / fallback | Syntax-highlighted tool cards, animated wait panels, eval cells, OMP-oriented presentation. |
| `markdown-styler` | [Markdown Styler](https://paseo.sh/plugins/Moyf/paseo-markdown-styler) | `Moyf/paseo-markdown-styler` | `chat-ui` | No | `client/web`, `addSettingsScreen` | full / full / unsupported | CSS stylesheet injection only; cleanly ignored on native mobile apps. |

> [!WARNING]
> Paseo plugins are trusted, unsandboxed code. Review each plugin's source repository before installing it on your daemon, and enable `pluginsEnabled` in Paseo settings only when you explicitly want to run plugins.

> [!NOTE]
> **Optional out-of-scope add-on (terminal only)**: If you also want to address sluggish terminal rendering separately from in-chat rendering, [`aborakati/ghosty-terminal`](https://paseo.sh/plugins/aborakati/ghosty-terminal) (WebGPU/WebGL2 + `libghostty-vt` WASM) can be installed independently. It is excluded from the chat-rendering catalog and profiles here.

> [!NOTE]
> **Why some `addTimelineTransformer` / `addWorkspacePanel` plugins coexist while others conflict**:
> Multiple `addWorkspacePanel` plugins register separate tabs without colliding. Targeted math transformers (`advanced-markdown`, `ratex-math-render`) operate on math expressions/code blocks rather than replacing tool-card chrome, so they can be paired with `refined-chat`. In contrast, `refined-chat`, `chat-polish`, and `beautiful-chat` all take over the full message/tool-card presentation layer and are marked mutually exclusive (`error`).

## Curated In-Chat Profiles

### 1. `recommended-ds-chat` — 75% Coverage (6 full, 0 partial, 2 gap / 8), 0 Blocking Conflicts, 1 Warning

Balanced in-chat rendering preset with zero Paseo layout changes. Includes the optional `artifacts` side tab for large visual explanations. Advisory warning: `code-block-renderer-overlap` between `advanced-markdown` and `graph-tables` — verify no fenced-language collisions during field testing.

```bash
# Dry-run install commands (generated by: npm run plan)
paseo plugin add zminds/graph-tables
paseo plugin add run3134/artifacts
paseo plugin add custyhs/advanced-markdown
paseo plugin add genodevelop/refined-chat

# Verify actual runtime plugin IDs registered on your daemon
paseo plugin ls

# Rollback (replace IDs below with the exact IDs shown by `paseo plugin ls` if they differ)
paseo plugin remove graph-tables
paseo plugin remove artifacts
paseo plugin remove advanced-markdown
paseo plugin remove refined-chat
```

### 2. `inline-genui-chat` — 69% Coverage (5 full, 1 partial, 2 gap / 8), 0 Conflicts, Mobile Note

Explores rich inline generative UI (`genui`) alongside the optional `artifacts` tab, offline WASM math (`ratex-math-render`, identical rendering on mobile), and non-invasive CSS styling (`markdown-styler`, ignored on mobile).

```bash
paseo plugin add derdennis1012/genui
paseo plugin add run3134/artifacts
paseo plugin add zedrover/ratex-math-render
paseo plugin add Moyf/paseo-markdown-styler

# Verify actual daemon IDs before uninstalling with `paseo plugin remove <id>`
paseo plugin ls
```

### 3. `minimal-inline-chat` — 69% Coverage (5 full, 1 partial, 2 gap / 8), 0 Blocking Conflicts, 1 Warning

Strictly inline inside the chat stream with **zero extra workspace tabs** (`graph-tables`, `advanced-markdown`, `refined-chat`). Ideal if you want the lightest possible change inside Paseo.

```bash
paseo plugin add zminds/graph-tables
paseo plugin add custyhs/advanced-markdown
paseo plugin add genodevelop/refined-chat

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

After manually testing one of the curated profiles in macOS Paseo (`>=0.23.2`), run these 4 benchmark prompts plus the mobile fallback check and record pass/fail notes in `docs/CONTEXT.md`:

1. **Interactive chart + dataset exploration**: Ask an agent to summarize a CSV/JSON dataset with a filterable table and comparison chart inline in chat (checks `graph-tables` or `genui`).
2. **Rich visual explanation**: Ask an agent to explain gradient descent or a statistical test with text in chat and an interactive HTML/SVG explanation (opened in `artifacts` for `recommended-ds-chat`/`inline-genui-chat`, or inline for `minimal-inline-chat`).
3. **LaTeX + Mermaid derivation**: Ask for a Bayes theorem or PCA derivation combining inline/display LaTeX equations and a Mermaid pipeline diagram (checks `advanced-markdown` or `ratex-math-render`).
4. **Tool-card readability**: Run a multi-step agent turn with file reads, edits, and shell commands to confirm collapsible tool/reasoning cards are clean and responsive (checks `refined-chat` or `markdown-styler`).
5. **Simplified mobile fallback**: Open the same chat on a compact window or mobile client and confirm messages remain readable without crashes or clipped layouts.

### Cycle 2 Go / No-Go Criteria

- **Stay on Preset (No Custom Plugin)**: If all 5 checks feel clean and the 2 OpenGhost gaps (`step-by-step-code-viz`, `image-region-annotation`) are rarely missed.
- **Build Targeted In-Chat `paseo-openghost` Plugin**: If at least one real friction point fails—specifically:
  - line-by-line Python/dataframe/memory execution visualization is needed for study,
  - plot/screenshot region annotation is needed in daily data science reviews,
  - existing plugin fragmentation causes conflicts or regressions across Paseo upgrades, or
  - inline visual explanations need tighter cohesion via a unified `addCodeBlockRenderer` / `addTimelineRenderer`.
