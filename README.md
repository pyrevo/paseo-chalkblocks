# paseo-openghost

OpenGhost-inspired **in-chat rendering** research, curated [Paseo](https://github.com/getpaseo/paseo) plugin presets, and validation tooling for **Data Science and Study**.

## Current Status — Cycle 1

Before writing a custom Paseo plugin from scratch, Cycle 1 documents and validates what existing [Paseo plugins](https://paseo.sh/plugins) can deliver **inside the agent chat stream**—**without modifying Paseo's global UI, sidebar, or layout chrome**—targeting [OpenGhost](https://github.com/ANDRETRIPOL/OpenGhost)-style visual explanations on **Desktop/Web (macOS/Linux/Windows)** with a **simplified mobile fallback**.

- **75% coverage (6 full, 0 partial, 2 gap / 8 in-chat OpenGhost capabilities)** with 0 blocking conflicts (1 advisory warning to verify during field testing) using `recommended-ds-chat`.
- **Scope enforced automatically**: chrome-modifying plugins (such as `moxonbox/paseo-refined`) are flagged with `modifiesPaseoChrome: true` and rejected from curated profiles by `validateCatalog` and `buildInstallPlan`.
- **2 remaining OpenGhost gaps**: `step-by-step-code-viz` (high priority) and `image-region-annotation` (medium priority).
- **Dry-run only**: no live daemon changes are made automatically.

## Curated In-Chat Profiles

| Profile ID | Focus | Coverage | Blocking Conflicts | Notes |
| --- | --- | --- | --- | --- |
| `recommended-ds-chat` | Default balanced Data Science in-chat stack | 75% (6 full, 0 partial, 2 gap / 8) | 0 (1 warning) | Combines `graph-tables`, optional `artifacts` tab, `advanced-markdown`, `refined-chat`. Verify `code-block-renderer-overlap` warning during field testing. |
| `inline-genui-chat` | Rich inline widgets via GenUI + offline math | 69% (5 full, 1 partial, 2 gap / 8) | 0 | Combines `genui`, optional `artifacts` tab, `ratex-math-render` (identical on mobile), `markdown-styler` (desktop/web CSS only; ignored on mobile). |
| `minimal-inline-chat` | Strictly inline, zero extra workspace tabs | 69% (5 full, 1 partial, 2 gap / 8) | 0 (1 warning) | Combines `graph-tables`, `advanced-markdown`, `refined-chat`. Verify `code-block-renderer-overlap` warning during field testing. |

## Quickstart

Requires Node.js `>=24.0.0` (uses native TypeScript execution and `node:test`, zero external dependencies).

```bash
npm test            # Run unit + integration tests
npm run validate    # Validate catalog schema, scope guard, and blocking conflicts
npm run report      # Print OpenGhost coverage, conflicts, and platform readiness per profile
npm run plan        # Print dry-run install/verify/rollback commands for recommended-ds-chat
```

To inspect another profile:

```bash
node src/cli.ts report --profile minimal-inline-chat
node src/cli.ts plan --profile inline-genui-chat
```

## Documentation & Data

- [`docs/PLUGIN_EVALUATION.md`](docs/PLUGIN_EVALUATION.md) — Full in-chat plugin comparison, mobile fallback policy, conflict matrix, dry-run install plans, and the Cycle 1 -> Cycle 2 field validation protocol.
- [`docs/CONTEXT.md`](docs/CONTEXT.md) — Development diary, architectural decisions, scope refinements, and domain glossary.
- [`presets/paseo-openghost-catalog.json`](presets/paseo-openghost-catalog.json) — Machine-readable catalog of in-chat capabilities, plugins, conflict rules, and profiles.
