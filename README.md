# paseo-openghost

A **first-party Paseo plugin** (`plugin/`) bringing [OpenGhost](https://github.com/ANDRETRIPOL/OpenGhost)-inspired **in-chat visual explanations** for **Data Science and Study**—without modifying Paseo's global UI, sidebar, or layout chrome, and without installing third-party plugins.

## Cycle 2 — First-Party Plugin (`paseo-openghost`)

Registers four cross-platform React Native fenced code-block renderers inside chat (plus one minimal, side-effect-free `agent.open.before` prompt hook):

| Fence Language | Alias | What It Renders In Chat |
| --- | --- | --- |
| `openghost-chart` | `og-chart` | Interactive `bar`, `line`, `scatter`, and `metric` views with tap-to-inspect details. |
| `openghost-table` | `og-table` | Searchable, sortable tables with horizontal scroll, numeric column stats, and row detail inspector. |
| `openghost-trace` | `og-trace` | Step-by-step code execution walkthrough highlighting active line, changed variables, call stack, and output (side-by-side on desktop, stacked on mobile). |
| `openghost-explain` | `og-explain` | Structured study cards with summary, intuition callout, formula legend, conceptual flow, takeaways, and pitfalls. |

**Security & platform posture**:
- Zero third-party runtime plugins required; zero shell commands, file I/O, network calls, or custom RPCs on the daemon.
- Pure React Native UI (`View`, `Text`, `Pressable`, `ScrollView`, `TextInput`) using host `theme.colors` and `theme.fontSize` — works across Desktop, Web, and Mobile with zero DOM hacks.
- Every block includes a `Visual / Source` toggle, a streaming placeholder while `closed === false`, and a raw-JSON fallback on validation errors.

### Install Locally (Manual — When Ready)

1. Enable plugins in Paseo (`Settings -> Plugins -> Enable plugins`).
2. Install from this local folder:
   ```bash
   paseo plugin install "$(pwd)/plugin"
   paseo plugin ls
   ```
3. After editing plugin source files, reload with:
   ```bash
   npm run typecheck:plugin
   paseo plugin reload paseo-openghost
   ```

*(No installation commands are executed automatically by this repo.)*

### Verify

```bash
npm test                  # Unit + integration tests (Cycle 1 harness + Cycle 2 plugin)
npm run typecheck:plugin  # tsc --noEmit against @getpaseo/plugin@0.23.2
npm run validate          # Validate Cycle 1 catalog schema, scope guard, and conflicts
```

---

## Cycle 1 — Third-Party Plugin Evaluation Harness (Reference)

Cycle 1 evaluated existing [Paseo plugins](https://paseo.sh/plugins) strictly scoped to **in-chat rendering** (zero Paseo chrome modifications) with a **simplified mobile fallback**, before deciding to build our own plugin in Cycle 2.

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
- [`docs/CONTEXT.md`](docs/CONTEXT.md) — Development diary (Cycle 1 & Cycle 2), architectural decisions, and domain glossary.
- [`docs/PLUGIN_EVALUATION.md`](docs/PLUGIN_EVALUATION.md) — Cycle 1 community plugin comparison, mobile fallback policy, and conflict matrix.
- [`presets/paseo-openghost-catalog.json`](presets/paseo-openghost-catalog.json) — Machine-readable Cycle 1 catalog.
