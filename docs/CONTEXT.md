# Development Diary & Domain Context (`paseo-openghost`)

## Project Purpose & Workflow

`paseo-openghost` tracks the evaluation, presets, and potential future implementation of an **OpenGhost-inspired visual interface** for **Paseo** (`getpaseo/paseo`) focused on **data science and study**.

Operating cycle (every iteration):

`recon -> plan + GitHub issue -> branch -> TDD execution -> adversarial review -> tests -> PR with explanation -> ask before merge`

Repository files, commits, issues, and PRs are maintained in English; direct user communication is in concise Italian. Both `docs/CONTEXT.md` and `README.md` are updated on every cycle.

---

## Cycle 1 — Existing Plugin Evaluation & Preset Harness

- **Date**: 2026-12-30
- **Issue**: [#1](https://github.com/pyrevo/paseo-openghost/issues/1)
- **Branch**: `feat/cycle-1-plugin-stack-preset`
- **Target environment**: Paseo CLI `0.23.2`, Node.js `v24.16.0`, macOS desktop/web primary with clean mobile fallback.

### Recon Findings

1. **Paseo Plugin API** exposes the core building blocks needed for an OpenGhost-like UX: `addCodeBlockRenderer`, `addTimelineTransformer`, `addTimelineRenderer`, `addWorkspacePanel`, `addAgentPanel`, `addFilePanel`, `addTheme`, `client/web.ts`, `addHook("agent.open.before")`, and `defineAgentTool`.
2. **OpenGhost (`ANDRETRIPOL/OpenGhost`)** combines a custom drawing engine (side-by-side charts, schemes, photos, videos), live Markdown/math/code highlighting, step-by-step code and memory visualization (variables, stack frames, heap arrows), and photo/region annotations.
3. **Existing Paseo ecosystem (`paseo.sh/plugins`)** already covers ~78% of these needs across separate plugins—including `moxonbox/paseo-refined` (layout/token saver/quick reply/Gantt), `aborakati/ghosty-terminal` (WebGPU/WebGL2 terminal solving sluggishness), `zminds/graph-tables`, `derdennis1012/genui`, `run3134/artifacts`, `custyhs/advanced-markdown`, `zedrover/ratex-math-render`, `genodevelop/refined-chat`, `lthieu96/chat-polish`, `ABorakati/beautiful-chat`, and `Moyf/paseo-markdown-styler`.

### Decisions & Rationale

1. **Preset & evaluation first (no custom Paseo plugin code in Cycle 1)**  
   *Why*: Avoids reinventing mature rendering plugins (`ghosty-terminal`, `artifacts`, `graph-tables`, `advanced-markdown`) before field-testing whether the curated stack satisfies daily data science and study workflows.
2. **Prioritize side-by-side visual explanations on Desktop/Web with clean mobile fallback**  
   *Why*: Matches the user's primary macOS Paseo workflow while preserving cross-platform readability.
3. **Zero-dependency Node 24 TypeScript harness built with TDD (`node:test`)**  
   *Why*: Node 24 runs erasable TypeScript natively with zero install overhead, works cleanly offline, and enforces schema safety, conflict detection, OpenGhost coverage accounting, and shell-safe dry-run install plans.
4. **Select `recommended-ds-study` as the default stack**  
   *Why*: Achieves 7/9 (78%) capability coverage with 0 blocking conflicts (and 1 advisory warning, `code-block-renderer-overlap`, to verify during field testing) by combining `ghosty-terminal`, `graph-tables`, `artifacts`, `advanced-markdown`, and `refined-chat`.

### Adversarial Review Outcomes (Cycle 1)

- Hardened shell safety by enforcing `SAFE_ID_PATTERN` on `plugin.id`, `profile.id`, and `rule.id` in `src/validator.ts` and `plugin.id` in `src/planner.ts`, plus strict HTTPS URL checks (no credentials or whitespace), duplicate slug detection, and `notes` type checks.
- Fixed coverage docs drift: corrected `generative-ui-maximal` to `72% (6 full, 1 partial, 2 gap / 9)` and `paseo-refined-workflow` to `67% (5 full, 2 partial, 2 gap / 9)` across `README.md` and `docs/PLUGIN_EVALUATION.md`.
- Added `overriddenConflicts` to `InstallPlan` so `--allow-conflicts` never silently hides bypassed blocking conflicts.
- Deduplicated `rule.pluginIds` inside `detectConflicts`, tightened `tsconfig.json` (`noUncheckedIndexedAccess`, `noUnusedLocals`, `noUnusedParameters`), refined catalog capability mappings (`advanced-markdown`, `paseo-refined`), added `style-overlap` and `code-block-renderer-overlap` warning rules, and strengthened integration tests to lock docs and CLI outputs together.

### Known OpenGhost Gaps (Candidates for Cycle 2)

- **`step-by-step-code-viz`** (high priority): line-by-line execution walkthrough with variables, loops, stack frames, and heap pointers.
- **`image-region-annotation`** (medium priority): interactive brush/comment annotations on plots or screenshots fed back to the agent.
- **Tight chat-to-panel visual sync**: OpenGhost automatically renders visuals beside text; Paseo plugins currently rely on agent skills and manual tab/panel switching.

### Scope Refinement (Cycle 1 Update before Merge)

- **Strict in-chat rendering focus**: User clarified they do **not** want to modify Paseo's global UI, sidebar, or layout chrome—only improve how agent outputs render inside the conversation stream.
- **Enforced via code**: Added `modifiesPaseoChrome: boolean` to `PluginEntry` and blocked chrome-modifying plugins from being included in any curated profile (`validateCatalog` and `buildInstallPlan`). `moxonbox/paseo-refined` remains in the catalog with `modifiesPaseoChrome: true` solely for auditability.
- **Standalone terminal add-on separated**: Removed `ghosty-terminal` from the chat-rendering catalog and profiles; documented separately in [`docs/PLUGIN_EVALUATION.md`](PLUGIN_EVALUATION.md) as an optional out-of-scope terminal add-on.
- **Simplified mobile fallback confirmed**: Rich Desktop/Web rendering with clean degraded fallback on iOS/Android is sufficient; no separate mobile rewrite or mobile-identical rendering requirement.
- **Refocused profiles**: `recommended-ds-chat` (`75%`, 6 full / 0 partial / 2 gap of 8), `inline-genui-chat` (`69%`, 5 full / 1 partial / 2 gap of 8), and `minimal-inline-chat` (`69%`, 5 full / 1 partial / 2 gap of 8, strictly inline with zero extra tabs).

### Next Gate (Cycle 1 -> Cycle 2)

Run the 5 field-validation benchmark prompts in [`docs/PLUGIN_EVALUATION.md`](PLUGIN_EVALUATION.md) inside macOS Paseo and decide whether to stay on the preset or start a custom `paseo-openghost` plugin targeting the remaining gaps.

---

## Domain Glossary

- **Catalog**: The versioned JSON dataset (`presets/paseo-openghost-catalog.json`) listing OpenGhost capabilities, candidate Paseo plugins, conflict rules, and curated profiles.
- **Capability Coverage**: Per-capability status for a profile—`full` (at least one plugin delivers it completely), `partial` (contributed incompletely, weighted `0.5` in percentage), or `gap` (uncovered).
- **Conflict Rule**: A machine-checked constraint between 2 or more plugins marked `error` (mutually exclusive, blocks install plans by default) or `warning` (overlapping behavior surfaced during planning).
- **Profile**: A named, reproducible subset of catalog plugins tailored to a specific workflow (`recommended-ds-study`, `generative-ui-maximal`, `paseo-refined-workflow`).
- **Dry-Run Install Plan**: Shell-safe `paseo plugin add`, verify (`paseo plugin ls`), and rollback (`paseo plugin remove`) commands plus prerequisites generated without modifying the user's live daemon.
