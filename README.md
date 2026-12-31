# Paseo OpenGhost

A community [Paseo](https://paseo.sh) plugin (`plugin/`) by [`pyrevo`](https://github.com/pyrevo) bringing [OpenGhost](https://github.com/ANDRETRIPOL/OpenGhost)-inspired **editorial in-chat visual explanations** for **Data Science and Study**—without modifying Paseo's global UI, sidebar, or layout chrome, and with zero third-party runtime plugin dependencies.

![Paseo OpenGhost](plugin/assets/slide-hero.png)

[Install from the Paseo Registry](https://paseo.sh/plugins/pyrevo/paseo-openghost) · [Watch the 15-second promo video](plugin/assets/paseo-openghost-promo-15s.mp4) · [Browse all showcase assets](plugin/assets/)

## Visual Renderers

Registers six cross-platform React Native fenced code-block renderers inside chat (plus one strict `json` fallback renderer). On the server, a minimal, side-effect-free `agent.open.before` hook appends concise format instructions and proactive anti-noise guidance for interactive sessions.

| Fence Language | Alias | Style | What It Renders In Chat |
| --- | --- | --- | --- |
| `openghost-flow` | `og-flow` | Editorial | Frameless inline flow diagrams with highlighted start and end nodes (horizontal on desktop, vertical on mobile). |
| `openghost-chart` | `og-chart` | Editorial | Multi-series `line` and `scatter` charts with nice X/Y axis ticks, top legend, gridlines, and end-of-line value labels; `bar` charts; `histogram` distributions; `heatmap` matrices (sequential & diverging); and `metric` KPI cards with magnitude-aware formatting, word-unit spacing, and `deltaTone`. |
| `openghost-table` | `og-table` | Card | Searchable, sortable tables with nested scrolling, unrounded overflow-safe numeric summaries, and row detail inspector. |
| `openghost-trace` | `og-trace` | Card | Step-by-step code execution walkthrough highlighting active line, changed variables, call stack, and output (side-by-side on desktop, stacked on mobile). |
| `openghost-explain` | `og-explain` | Editorial | Lightweight study cards with summary, intuition callout, Unicode-formatted formula + legend, highlighted flow diagram, takeaways, and pitfalls. |
| `openghost-interactive` | `og-sim` | Editorial | Explorable parameter sandboxes with live parametric curves (with optional `markerX`), sliders/steppers, preset pills, dynamic comparison bars, live-evaluated formulas (safe recursive-descent parser, zero `eval`), and threshold verdict badges. |

**Security & platform posture**:
- Zero third-party runtime plugin dependencies; zero shell commands, file I/O, network calls, or custom RPCs on the daemon.
- Pure React Native UI (`View`, `Text`, `Pressable`, `ScrollView`, `TextInput`) using host `theme.colors` and `theme.fontSize` (with an automatic high-contrast OpenGhost blue accent fallback when a host theme uses a monochrome white/black accent) — works across Desktop, Web, and Mobile with zero DOM hacks.
- Every block includes a `Visual / Source` toggle, a streaming indicator while `!closed && phase === "streaming"`, an unclosed-fence error banner when `!closed && phase === "complete"`, and a scrollable raw-JSON fallback on validation errors.
- Includes a strict `json` fallback renderer (`openghost-json-fallback`) for models that accidentally tag a valid OpenGhost payload with ` ```json `; normal JSON blocks remain untouched.

## Install

**Requires Paseo `>= 0.23.2` on both the daemon and app.**

> **Registry**: `v0.2.0` is approved and pinned in the official [Paseo plugin registry](https://paseo.sh/plugins/pyrevo/paseo-openghost) ([`getpaseo/plugins#8395`](https://github.com/getpaseo/plugins/pull/8395)). It ships all six renderers (including `openghost-interactive` / `og-sim`) and the showcase media pack.

1. Enable plugins in Paseo (`Settings -> Plugins -> Enable plugins`).
2. Install from the Paseo plugin registry (recommended) or from GitHub / a local checkout:
   ```bash
   # Recommended: official Paseo plugin registry (pinned to v0.2.0)
   paseo plugin add pyrevo/paseo-openghost

   # Alternative: GitHub monorepo pinned to v0.2.0
   paseo plugin install github:pyrevo/paseo-openghost:plugin --ref v0.2.0

   # Or track latest changes on main
   paseo plugin install github:pyrevo/paseo-openghost:plugin --ref main

   # Or from a local checkout
   paseo plugin install "$(pwd)/plugin"

   paseo plugin ls
   ```
3. After updating plugin source files locally, reload with:
   ```bash
   npm run typecheck:plugin
   paseo plugin reload paseo-openghost
   ```

*(No installation commands are executed automatically by this repo.)*

## Try It

### Prompt an agent

In any interactive Paseo chat session whose provider supports `appendSystemPrompt`, the `agent.open.before` hook teaches the agent when and how to emit the six OpenGhost fence formats automatically. Paste a prompt like:

```text
Explain how Ridge (L2) regularization shrinks a regression coefficient.
Include an interactive openghost-interactive sandbox varying lambda from 0 to 4,
plus a compact openghost-flow showing the training pipeline. Do not edit any files.
```

### Or paste a minimal fenced block

> *Note: live `plot` curves and `thresholds` badges are on `main` (shipping in `v0.3.0`). Installing `v0.2.0` from the registry renders the sliders, bars, presets, and live formula.*

```openghost-interactive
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
- [`plugin/assets/`](plugin/assets/) — English 1920×1080 showcase slides, 15s promo video, and light mobile screenshots referenced in `plugin/paseo-plugin.json`.
- [`docs/PUBLISHING.md`](docs/PUBLISHING.md) — Release checklist, GitHub monorepo install, optional npm publish, and `getpaseo/plugins` submission steps.
- [`docs/CONTEXT.md`](docs/CONTEXT.md) — Development diary, architectural decisions, and domain glossary.
- [`docs/PLUGIN_EVALUATION.md`](docs/PLUGIN_EVALUATION.md) — Cycle 1 community plugin comparison, mobile fallback policy, and conflict matrix.
- [`presets/paseo-openghost-catalog.json`](presets/paseo-openghost-catalog.json) — Machine-readable Cycle 1 catalog.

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
npm run report      # Print OpenGhost coverage, conflicts, and platform readiness per profile
npm run plan        # Print dry-run install/verify/rollback commands for recommended-ds-chat
```

</details>
