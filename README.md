# Paseo Chalkblocks

A community [Paseo](https://paseo.sh) plugin (`plugin/`) by [`pyrevo`](https://github.com/pyrevo) bringing **editorial in-chat visual explanations** for **science and study**—without modifying Paseo's global UI, sidebar, or layout chrome, and with zero third-party runtime plugin dependencies.

Inspired by [OpenGhost](https://github.com/ANDRETRIPOL/OpenGhost); this is an independent community plugin for Paseo.

![Paseo Chalkblocks](plugin/assets/slide-hero.png)

[Watch the 15-second promo video](docs/media/paseo-chalkblocks-promo-15s.mp4) · [Browse all showcase assets](plugin/assets/)

## Visual Renderers

Registers six cross-platform React Native fenced code-block renderers inside chat (plus one strict `json` fallback renderer). On the server, a minimal, side-effect-free `agent.open.before` hook appends concise format instructions teaching interactive sessions the `chalk-*` fence tags.

| Fence Language | Permanent Aliases | Style | What It Renders In Chat |
| --- | --- | --- | --- |
| `chalk-flow` | `openghost-flow`, `og-flow` | Editorial | Frameless inline flow diagrams with highlighted start and end nodes (horizontal on desktop, vertical on mobile). |
| `chalk-chart` | `openghost-chart`, `og-chart` | Editorial | Multi-series `line` and `scatter` charts with nice X/Y axis ticks, top legend, gridlines, end-of-line value labels, optional `referenceLines`, scatter point annotations (unlocking volcano / effect-size vs significance plots), and uncertainty via `error` or `ciLow`/`ciHigh` (shaded confidence bands on `line` by default with `band: false` for discrete whiskers, plus whiskers on `scatter` and `bar`); `bar` charts; `histogram` distributions; `heatmap` matrices (sequential & diverging); and `metric` KPI cards with magnitude-aware formatting, word-unit spacing, and `deltaTone`. |
| `chalk-table` | `openghost-table`, `og-table` | Card | Searchable, sortable tables with nested scrolling, unrounded overflow-safe numeric summaries, and row detail inspector. |
| `chalk-trace` | `openghost-trace`, `og-trace` | Card | Step-by-step code execution walkthrough highlighting active line, changed variables, call stack, and output (side-by-side on desktop, stacked on mobile). |
| `chalk-explain` | `openghost-explain`, `og-explain` | Editorial | Lightweight study cards with summary, intuition callout, Unicode-formatted formula + legend, highlighted flow diagram, takeaways, and pitfalls. |
| `chalk-interactive` | `openghost-interactive`, `og-sim` | Editorial | Explorable parameter sandboxes with live parametric curves (with optional `markerX`), sliders/steppers, preset pills, dynamic comparison bars, live-evaluated formulas (safe recursive-descent parser, zero `eval`), and threshold verdict badges. |

**Security & platform posture**:
- Zero third-party runtime plugin dependencies; zero shell commands, file I/O, network calls, or custom RPCs on the daemon.
- Pure React Native UI (`View`, `Text`, `Pressable`, `ScrollView`, `TextInput`) with a two-layer color architecture: native host `theme.colors` for UI chrome (with a role-based WCAG contrast guard against the enclosing surface: `4.5:1` for text, `3:1` for graphics, lightness-only adjustment preserving hue) paired with an appearance-aware, colorblind-safe 6-series Okabe-Ito/Tol categorical palette (order-independent per fixed set of series names, avoiding `muted` and host `status*` tokens) plus symmetric Coolwarm/RdBu diverging and Viridis/YlGnBu sequential heatmap colormaps with a visual colorbar legend — works across Desktop, Web, and Mobile with zero DOM hacks.
- Every block includes a `Visual / Source` toggle, a streaming indicator while `!closed && phase === "streaming"`, an unclosed-fence error banner when `!closed && phase === "complete"`, and a scrollable raw-JSON fallback on validation errors.
- Includes a strict `json` fallback renderer (`chalk-json-fallback`) for models that accidentally tag a valid Chalkblocks payload with ` ```json `; normal JSON blocks remain untouched.

## Install

**Requires Paseo `>= 0.23.2` on both the daemon and app.**

> **Rename note**: Renamed from `paseo-openghost` to `paseo-chalkblocks` (31 December 2026) to respect the inspiring project's name clause. All `openghost-*` and `og-*` fence tags remain permanent compatibility aliases. Live on the [Paseo Plugin Registry](https://paseo.sh/plugins/pyrevo/paseo-chalkblocks) as `pyrevo/paseo-chalkblocks`.

1. Enable plugins in Paseo (`Settings -> Plugins -> Enable plugins`).
2. Install from the official Paseo Plugin Registry (recommended) or from GitHub / a local checkout:
   ```bash
   # Recommended: official Paseo Plugin Registry
   paseo plugin add pyrevo/paseo-chalkblocks

   # Or install a pinned GitHub release tag directly
   paseo plugin install github:pyrevo/paseo-chalkblocks:plugin --ref v0.4.0

   # Or track latest changes on main
   paseo plugin install github:pyrevo/paseo-chalkblocks:plugin --ref main

   # Or from a local checkout
   paseo plugin install "$(pwd)/plugin"

   paseo plugin ls
   ```
3. After updating plugin source files locally, reload with:
   ```bash
   npm run typecheck:plugin
   paseo plugin reload paseo-chalkblocks
   ```

*(No installation commands are executed automatically by this repo.)*

## Try It

### Prompt an agent

In any interactive Paseo chat session whose provider supports `appendSystemPrompt`, the `agent.open.before` hook teaches the agent when and how to emit the six `chalk-*` fence formats automatically. Paste a prompt like:

```text
Explain how Ridge (L2) regularization shrinks a regression coefficient.
Include an interactive chalk-interactive sandbox varying lambda from 0 to 4,
plus a compact chalk-flow showing the training pipeline. Do not edit any files.
```

### Or paste a minimal fenced block

```chalk-interactive
{
  "title": "Ridge (L2) Coefficient Shrinkage",
  "subtitle": "Orthonormal feature with OLS estimate β̂_OLS = 1.00",
  "params": [
    { "name": "lambda", "label": "Penalty (λ)", "min": 0, "max": 4, "default": 1, "step": 0.25 }
  ],
  "plot": {
    "xMin": 0,
    "xMax": 4,
    "steps": 32,
    "xLabel": "λ",
    "yLabel": "β̂_ridge / β̂_OLS",
    "yMin": 0,
    "yMax": 1,
    "markerX": "lambda",
    "curves": [
      { "name": "Shrinkage", "expression": "1 / (1 + x)", "color": "accent" }
    ]
  },
  "bars": [
    { "label": "OLS estimate", "value": 1, "max": 1, "precision": 2, "color": "muted" },
    { "label": "Ridge estimate", "value": "1 / (1 + lambda)", "max": 1, "precision": 2, "color": "accent" }
  ],
  "outputs": [
    {
      "label": "Shrunk coefficient β̂_ridge",
      "expression": "1 / (1 + lambda)",
      "formula": "\\frac{1}{1 + {{lambda}}}",
      "precision": 3,
      "color": "accent",
      "thresholds": [
        { "min": 0.75, "label": "Light shrinkage", "tone": "warning" },
        { "min": 0.35, "max": 0.75, "label": "Balanced", "tone": "success" },
        { "max": 0.35, "label": "Strong shrinkage", "tone": "danger" }
      ]
    }
  ],
  "presets": [
    { "label": "No penalty", "values": { "lambda": 0 } },
    { "label": "Strong L2", "values": { "lambda": 4 } }
  ],
  "caption": "Increasing λ shrinks the estimate smoothly toward zero without setting it exactly to zero."
}
```

#### Volcano / effect-size vs significance (`chalk-chart`)

Differential expression is the classic example, and the same scatter + `referenceLines` pattern generalizes to any effect-size vs statistical significance screen (A/B tests, feature screens, anomaly detection, meta-analysis):

```chalk-chart
{
  "title": "Effect Size vs Statistical Significance (Volcano Plot)",
  "subtitle": "Classic differential expression pattern — generalizes to any effect-size vs p-value screen",
  "type": "scatter",
  "xLabel": "log2 Fold Change",
  "yLabel": "-log10(p-value)",
  "caption": "Dashed lines mark |log2FC| = 1 and p = 0.05 (-log10 p = 1.301). Only top hits are labeled.",
  "referenceLines": [
    { "axis": "x", "value": -1, "label": "log2FC = -1", "tone": "warning", "style": "dashed" },
    { "axis": "x", "value": 1, "label": "log2FC = +1", "tone": "warning", "style": "dashed" },
    { "axis": "y", "value": 1.301, "label": "p = 0.05", "tone": "danger", "style": "dashed" }
  ],
  "series": [
    {
      "name": "Up-regulated",
      "color": "danger",
      "data": [
        { "x": 2.8, "y": 4.9, "label": "CXCL10" },
        { "x": 2.2, "y": 3.7, "label": "IFIT1" },
        { "x": 1.3, "y": 1.9 }
      ]
    },
    {
      "name": "Down-regulated",
      "color": "accent",
      "data": [
        { "x": -2.6, "y": 4.4, "label": "COL1A1" },
        { "x": -1.9, "y": 3.1, "label": "MYC" },
        { "x": -1.2, "y": 1.6 }
      ]
    },
    {
      "name": "Not significant",
      "color": "muted",
      "data": [
        { "x": -0.7, "y": 0.7 },
        { "x": 0.0, "y": 0.2 },
        { "x": 0.8, "y": 0.9 },
        { "x": 1.4, "y": 0.8 }
      ]
    }
  ]
}
```

### Full schemas

Schema definitions live in [`plugin/shared/`](plugin/shared/) ([`flow.ts`](plugin/shared/flow.ts), [`chart.ts`](plugin/shared/chart.ts), [`table.ts`](plugin/shared/table.ts), [`trace.ts`](plugin/shared/trace.ts), [`explain.ts`](plugin/shared/explain.ts), [`interactive.ts`](plugin/shared/interactive.ts)) alongside the system prompt in [`plugin/shared/prompt.ts`](plugin/shared/prompt.ts).

## Verify & CI

GitHub Actions CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs `npm --prefix plugin ci`, `npm run typecheck:plugin`, `npm test`, and `npm run validate` on every PR and push to `main`. A separate weekly/manual workflow ([`.github/workflows/paseo-compat.yml`](.github/workflows/paseo-compat.yml)) tests against the latest `@getpaseo/plugin` on npm without blocking PR checks.

```bash
npm test                  # Unit + integration tests (plugin + catalog harness)
npm run typecheck:plugin  # tsc --noEmit against @getpaseo/plugin@0.23.2
npm run pack:plugin:check # Dry-run tarball check inside plugin/
npm run validate          # Validate Cycle 1 catalog schema, scope guard, and conflicts
```

## Documentation & Data

- [`plugin/OVERVIEW.md`](plugin/OVERVIEW.md) — Paseo plugin listing overview and capabilities/limits summary.
- [`CHANGELOG.md`](CHANGELOG.md) — Release history and rename migration notes.
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — Local setup, verification commands, and architectural guardrails.
- [`plugin/assets/`](plugin/assets/) — 7 English 1920×1080 showcase slides and promo video referenced in `plugin/paseo-plugin.json`, plus 3 raw mobile screenshots kept on disk (excluded from `manifest.media`).
- [`docs/media/paseo-chalkblocks-promo-15s.mp4`](docs/media/paseo-chalkblocks-promo-15s.mp4) — 15-second horizontal promo video.
- [`docs/PUBLISHING.md`](docs/PUBLISHING.md) — Release checklist, GitHub monorepo install, optional npm publish, and `getpaseo/plugins` submission steps.
- [`docs/CONTEXT.md`](docs/CONTEXT.md) — Development diary, architectural decisions, and domain glossary.
- [`docs/PLUGIN_EVALUATION.md`](docs/PLUGIN_EVALUATION.md) — Cycle 1 community plugin comparison, mobile fallback policy, and conflict matrix.
- [`presets/paseo-chalkblocks-catalog.json`](presets/paseo-chalkblocks-catalog.json) — Machine-readable Cycle 1 catalog.

---

<details>
<summary>For contributors: Cycle 1 third-party plugin evaluation harness</summary>

Before building this standalone plugin, Cycle 1 evaluated existing [Paseo plugins](https://paseo.sh/plugins) strictly scoped to **in-chat rendering** (zero Paseo chrome modifications) with a **simplified mobile fallback**. See [`docs/PLUGIN_EVALUATION.md`](docs/PLUGIN_EVALUATION.md) for the full comparison and [`docs/CONTEXT.md`](docs/CONTEXT.md) for the development diary.

| Profile ID | Focus | Coverage | Blocking Conflicts | Notes |
| --- | --- | --- | --- | --- |
| `recommended-ds-chat` | Default balanced Data Science in-chat stack | 75% (6 full, 0 partial, 2 gap / 8) | 0 (1 warning) | Combines `graph-tables`, optional `artifacts` tab, `advanced-markdown`, `refined-chat`. Verify `code-block-renderer-overlap` warning during field testing. |
| `inline-genui-chat` | Rich inline widgets via GenUI + offline math | 69% (5 full, 1 partial, 2 gap / 8) | 0 | Combines `genui`, optional `artifacts` tab, `ratex-math-render` (identical on mobile), `markdown-styler` (desktop/web CSS only; ignored on mobile). |
| `minimal-inline-chat` | Strictly inline, zero extra workspace tabs | 69% (5 full, 1 partial, 2 gap / 8) | 0 (1 warning) | Combines `graph-tables`, `advanced-markdown`, `refined-chat`. Verify `code-block-renderer-overlap` warning during field testing. |

```bash
npm run report      # Print visual capability coverage, conflicts, and platform readiness per profile
npm run plan        # Print dry-run install/verify/rollback commands for recommended-ds-chat
```

</details>
