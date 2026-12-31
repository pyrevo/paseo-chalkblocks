# paseo-openghost

A **first-party Paseo plugin** (`plugin/`) bringing [OpenGhost](https://github.com/ANDRETRIPOL/OpenGhost)-inspired **editorial in-chat visual explanations** for **Data Science and Study**—without modifying Paseo's global UI, sidebar, or layout chrome, and without installing third-party plugins.

## First-Party Plugin (`paseo-openghost` — Cycle 6)

Registers six cross-platform React Native fenced code-block renderers inside chat (plus one strict `json` fallback renderer and one minimal, side-effect-free `agent.open.before` prompt hook with proactive anti-noise triggers and provider diagnostics):

| Fence Language | Alias | Style | What It Renders In Chat |
| --- | --- | --- | --- |
| `openghost-flow` | `og-flow` | Editorial | Frameless inline flow diagrams with highlighted start and end nodes (horizontal on desktop, vertical on mobile). |
| `openghost-chart` | `og-chart` | Editorial | Multi-series `line` and `scatter` charts with nice X/Y axis ticks, top legend, gridlines, and end-of-line value labels; `bar` charts; `histogram` distributions; `heatmap` matrices (sequential & diverging); and `metric` KPI cards with magnitude-aware formatting, word-unit spacing, and `deltaTone`. |
| `openghost-table` | `og-table` | Card | Searchable, sortable tables with nested scrolling, unrounded overflow-safe numeric summaries, and row detail inspector. |
| `openghost-trace` | `og-trace` | Card | Step-by-step code execution walkthrough highlighting active line, changed variables, call stack, and output (side-by-side on desktop, stacked on mobile). |
| `openghost-explain` | `og-explain` | Editorial | Lightweight study cards with summary, intuition callout, Unicode-formatted math formula + legend, highlighted flow diagram, takeaways, and pitfalls. |
| `openghost-interactive` | `og-sim` | Editorial | Explorable parameter sandboxes with sliders/steppers, preset pills, dynamic comparison bars, and live-evaluated formulas (safe recursive-descent parser, zero `eval`). |

**Security & platform posture**:
- Zero third-party runtime plugins required; zero shell commands, file I/O, network calls, or custom RPCs on the daemon.
- Pure React Native UI (`View`, `Text`, `Pressable`, `ScrollView`, `TextInput`) using host `theme.colors` and `theme.fontSize` — works across Desktop, Web, and Mobile with zero DOM hacks.
- Every block includes a `Visual / Source` toggle, a streaming indicator while `!closed && phase === "streaming"`, an unclosed-fence error banner when `!closed && phase === "complete"`, and a scrollable raw-JSON fallback on validation errors.
- Includes a strict `json` fallback renderer (`openghost-json-fallback`) for models that accidentally tag a valid OpenGhost payload with ` ```json `; normal JSON blocks remain untouched.

### Install or Reload Locally (Manual)

1. Enable plugins in Paseo (`Settings -> Plugins -> Enable plugins`).
2. Install from this local folder or directly from the GitHub monorepo subpath:
   ```bash
   paseo plugin install "$(pwd)/plugin"
   # Or from GitHub:
   paseo plugin install github:pyrevo/paseo-openghost:plugin --ref main
   paseo plugin ls
   ```
3. After updating plugin source files, reload with:
   ```bash
   npm run typecheck:plugin
   paseo plugin reload paseo-openghost
   ```

*(No installation commands are executed automatically by this repo.)*

### Verify & CI

GitHub Actions CI (`.github/workflows/ci.yml`) runs `npm --prefix plugin ci`, `npm run typecheck:plugin`, `npm test`, and `npm run validate` on every PR and push to `main`. A separate weekly/manual workflow (`.github/workflows/paseo-compat.yml`) tests against the latest `@getpaseo/plugin` on npm without blocking PR checks.

```bash
npm test                  # Unit + integration tests (Cycle 1 harness + Cycles 2–6 plugin)
npm run typecheck:plugin  # tsc --noEmit against @getpaseo/plugin@0.23.2
npm run pack:plugin:check # Dry-run tarball check inside plugin/
npm run validate          # Validate Cycle 1 catalog schema, scope guard, and conflicts
```

---

## Cycle 1 — Third-Party Plugin Evaluation Harness (Reference)

Cycle 1 evaluated existing [Paseo plugins](https://paseo.sh/plugins) strictly scoped to **in-chat rendering** (zero Paseo chrome modifications) with a **simplified mobile fallback**, before building our own plugin in Cycles 2–6.

| Profile ID | Focus | Coverage | Blocking Conflicts | Notes |
| --- | --- | --- | --- | --- |
| `recommended-ds-chat` | Default balanced Data Science in-chat stack | 75% (6 full, 0 partial, 2 gap / 8) | 0 (1 warning) | Combines `graph-tables`, optional `artifacts` tab, `advanced-markdown`, `refined-chat`. Verify `code-block-renderer-overlap` warning during field testing. |
| `inline-genui-chat` | Rich inline widgets via GenUI + offline math | 69% (5 full, 1 partial, 2 gap / 8) | 0 | Combines `genui`, optional `artifacts` tab, `ratex-math-render` (identical on mobile), `markdown-styler` (desktop/web CSS only; ignored on mobile). |
| `minimal-inline-chat` | Strictly inline, zero extra workspace tabs | 69% (5 full, 1 partial, 2 gap / 8) | 0 (1 warning) | Combines `graph-tables`, `advanced-markdown`, `refined-chat`. Verify `code-block-renderer-overlap` warning during field testing. |

```bash
npm run report      # Print OpenGhost coverage, conflicts, and platform readiness per profile
npm run plan        # Print dry-run install/verify/rollback commands for recommended-ds-chat
```

## Documentation & Data

- [`plugin/OVERVIEW.md`](plugin/OVERVIEW.md) — Paseo plugin listing overview and capabilities/limits summary.
- [`plugin/assets/`](plugin/assets/) — English 1920×1080 showcase slides, 15s promo video, and light mobile screenshots referenced in `plugin/paseo-plugin.json`.
- [`docs/PUBLISHING.md`](docs/PUBLISHING.md) — Release checklist, GitHub monorepo install, optional npm publish, and `getpaseo/plugins` submission steps.
- [`docs/CONTEXT.md`](docs/CONTEXT.md) — Development diary (Cycles 1–6), architectural decisions, and domain glossary.
- [`docs/PLUGIN_EVALUATION.md`](docs/PLUGIN_EVALUATION.md) — Cycle 1 community plugin comparison, mobile fallback policy, and conflict matrix.
- [`presets/paseo-openghost-catalog.json`](presets/paseo-openghost-catalog.json) — Machine-readable Cycle 1 catalog.
