# paseo-openghost

OpenGhost-inspired visual interface research, curated [Paseo](https://github.com/getpaseo/paseo) plugin presets, and validation tooling for **Data Science and Study**.

## Current Status — Cycle 1

Before writing a custom Paseo plugin from scratch, Cycle 1 documents and validates what existing [Paseo plugins](https://paseo.sh/plugins) can deliver on **Desktop/Web (macOS primary)** with a clean **mobile fallback**, specifically targeting [OpenGhost](https://github.com/ANDRETRIPOL/OpenGhost)-style **side-by-side visual explanations** and fixing sluggish terminal rendering.

- **78% coverage (7 full, 0 partial, 2 gap / 9 OpenGhost capabilities)** with 0 blocking conflicts (1 advisory warning to verify during field testing) using the `recommended-ds-study` preset.
- **2 remaining OpenGhost gaps**: `step-by-step-code-viz` (high priority) and `image-region-annotation` (medium priority).
- **Dry-run only**: no live daemon changes are made automatically.

## Curated Profiles

| Profile ID | Focus | Coverage | Blocking Conflicts | Notes |
| --- | --- | --- | --- | --- |
| `recommended-ds-study` | Default balanced Data Science & Study stack | 78% (7 full, 0 partial, 2 gap / 9) | 0 (1 warning) | Combines `ghosty-terminal`, `graph-tables`, `artifacts`, `advanced-markdown`, `refined-chat`. Verify `code-block-renderer-overlap` warning during field testing. |
| `generative-ui-maximal` | Rich inline widgets via GenUI + offline math | 72% (6 full, 1 partial, 2 gap / 9) | 0 | Combines `ghosty-terminal`, `genui`, `artifacts`, `ratex-math-render`, `markdown-styler` (desktop/web CSS only; ignored on mobile). |
| `paseo-refined-workflow` | Evaluates `moxonbox/paseo-refined` with DS visuals | 67% (5 full, 2 partial, 2 gap / 9) | 0 | Combines `ghosty-terminal`, `paseo-refined`, `graph-tables`, `artifacts`, `ratex-math-render`. |

## Quickstart

Requires Node.js `>=24.0.0` (uses native TypeScript execution and `node:test`, zero external dependencies).

```bash
npm test            # Run unit + integration tests
npm run validate    # Validate catalog schema and check for blocking profile conflicts
npm run report      # Print OpenGhost coverage, conflicts, and platform readiness per profile
npm run plan        # Print dry-run install/verify/rollback commands for recommended-ds-study
```

To inspect another profile:

```bash
node src/cli.ts report --profile paseo-refined-workflow
node src/cli.ts plan --profile generative-ui-maximal
```

## Documentation & Data

- [`docs/PLUGIN_EVALUATION.md`](docs/PLUGIN_EVALUATION.md) — Full plugin comparison, conflict matrix, dry-run install plans, and the Cycle 1 -> Cycle 2 field validation protocol.
- [`docs/CONTEXT.md`](docs/CONTEXT.md) — Development diary, architectural decisions, rationale, and domain glossary.
- [`presets/paseo-openghost-catalog.json`](presets/paseo-openghost-catalog.json) — Machine-readable catalog of capabilities, plugins, conflict rules, and profiles.
