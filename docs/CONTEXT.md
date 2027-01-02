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

## Cycle 2 — First-Party In-Chat Paseo Plugin (`paseo-openghost`)

- **Date**: 2026-12-30
- **Issue**: [#3](https://github.com/pyrevo/paseo-openghost/issues/3)
- **Branch**: `feat/cycle-2-openghost-chat-plugin`
- **Target**: Paseo `>=0.23.2` (verified against `@getpaseo/plugin@0.23.2` TypeScript definitions), React Native cross-platform (Desktop/Web + mobile fallback).

### Why Move Directly to Cycle 2

After Cycle 1, the user rightly questioned installing multiple unsandboxed third-party community plugins. Building our own minimal, auditable, TDD-verified plugin inside `plugin/` eliminates third-party trust risk while focusing strictly on in-chat data science and study visualization with **zero Paseo chrome changes**.

### Decisions & Rationale

1. **Isolated `plugin/` package inside the same repo**  
   *Why*: Keeps Cycle 1 evaluation tooling zero-dependency while giving `plugin/` its own clean Paseo manifest, `node_modules`, and `tsc --noEmit` check against `@getpaseo/plugin@0.23.2`.
2. **Pure React Native `addCodeBlockRenderer` visualizers (4 fenced languages)**  
   *Why*: Using only `View`, `Text`, `Pressable`, `ScrollView`, `TextInput`, and host `theme.colors` / `theme.fontSize` guarantees Desktop, Web, and Mobile compatibility with zero DOM/HTML hacks and zero modifications to Paseo's sidebar, header, or layout.
   - `openghost-chart` (`og-chart`): `bar`, `line`, `scatter`, and `metric` views with tap-to-inspect details.
   - `openghost-table` (`og-table`): filterable, sortable tables, numeric column summaries, and row detail inspector.
   - `openghost-trace` (`og-trace`): OpenGhost-style step-by-step code execution walkthrough with automatic changed-variable highlighting, call stack, and output (side-by-side on wide screens, stacked on compact/mobile).
   - `openghost-explain` (`og-explain`): structured study card with summary, intuition, formula legend, visual flow, takeaways, and pitfalls.
3. **Minimal, side-effect-free server hook (`agent.open.before`)**  
   *Why*: Teaches interactive agents the 4 block schemas via `appendSystemPrompt` (only when `!request.background` and `capabilities.appendSystemPrompt` is true, deduplicated). Performs zero file I/O, zero network calls, zero process spawns, and registers no RPCs.
4. **Always-recoverable UX (`closed` + `phase` + error fallback + `Visual / Source` toggle)**  
   *Why*: Shows a lightweight streaming placeholder only while `!closed && phase === "streaming"`, displays an unclosed-fence error banner when `!closed && phase === "complete"`, and falls back to raw JSON + clear error banner if parsing or Zod validation fails so output is never lost.

### Adversarial Review Outcomes (Cycle 2)

- Fixed unclosed completed fences staying stuck on `"Streaming visual block..."` by forwarding `input.phase` to `BlockFrame`.
- Wrapped horizontal `ScrollView` inside a vertical `ScrollView` (`maxHeight: 320`, `nestedScrollEnabled`) for both `Source` view and parse-error raw fallback; added `nestedScrollEnabled` in `TableBlock` and `TraceBlock` (with `minWidth: "100%"` on `contentContainerStyle`).
- Aligned `OPENGHOST_SYSTEM_PROMPT` strictly with Zod schemas (stringified `variables[].value`, quoted `code` strings, required `chart.data[].value`, table cell/align/bound rules).
- Replaced fixed 2-decimal formatting with magnitude-aware `formatNumber` (preserves small values such as p-values and learning rates) and made `computeNumericSummaries` compute an unrounded overflow-safe mean.
- Added shared `MONO_FONT` (`Menlo` on iOS, `monospace` elsewhere) and `clampFontSize` (`>= 10`).
- Added `purpose !== "interactive"` guard in `handleAgentOpenBefore`, rejected `__proto__`/`constructor`/`prototype` keys and switched to `Object.hasOwn` in `table-engine.ts`/`TableBlock.tsx`, guarded `Infinity`/`NaN` overflow in `chart-math.ts` and `clampStepIndex(NaN, ...)`, respected explicit `changed: false` in `trace-engine.ts`, added case-insensitive numeric string sorting, stabilized `TableBlock` row keys with `WeakMap`, removed `!` non-null assertions, added `selectable` text, and expanded `plugin-contract.test.ts` audits across `client/`, `server/`, and `shared/`.
- **Field-test fixes (Morpheus real output)**: preserved 4 significant digits in `formatNumber` so `0.913` and `0.909` no longer collapse to `0.91`, inserted a space before multi-letter word units (`0.913 AUC`, `0.243 nats`, `0.021 pp`) while keeping symbols tight (`42.7s`, `89.2%`), and added optional `deltaTone: "positive" | "negative" | "neutral"` so improvements like lower log-loss (`-0.018`) can render green.

---

## Cycle 3 — OpenGhost Editorial UI, Multi-Series Charts, `openghost-flow` & CI

- **Date**: 2026-12-30
- **Issue**: [#5](https://github.com/pyrevo/paseo-openghost/issues/5)
- **Branch**: `feat/cycle-3-openghost-editorial-ui`
- **Goal**: Close the visual gap between the Cycle 2 MVP and OpenGhost's original editorial presentation (observed directly against an OpenGhost reference screenshot), sharpen proactive agent adoption, and add GitHub Actions CI ready for `main` branch protection.

### Decisions & Rationale

1. **Frameless editorial mode (`BlockFrame` `variant="editorial"`)**  
   *Why*: In OpenGhost, diagrams and plots live directly on the chat background rather than inside heavy bordered cards with loud header pills. Applied `editorial` to `FlowBlock`, `ChartBlock`, and `ExplainBlock` while keeping `card` mode for interactive `TableBlock` and `TraceBlock` workbenches.
2. **Standalone `openghost-flow` (`og-flow`) block**  
   *Why*: Lets agents drop crisp horizontal flow diagrams (e.g. `Query → Root → Branch → Leaf → Row`) with highlighted start/end nodes directly between prose paragraphs without opening a full `explain` card.
3. **Backward-compatible multi-series `openghost-chart` with nice axes**  
   *Why*: Added optional `series` (1..6 curves) alongside existing `data`, plus `computeNiceTicks`, top legend, subtle horizontal gridlines, X/Y tick labels, and right-side end-of-line value labels.
4. **Proactive `OPENGHOST_SYSTEM_PROMPT` triggers + diagnostic log**  
   *Why*: Replaced passive phrasing (*"you may emit"*) with clear triggers for when to emit each block, and added a minimal log when an interactive provider has `appendSystemPrompt: false` (visible via `paseo plugin logs paseo-openghost`).
5. **GitHub Actions CI (`.github/workflows/ci.yml`)**  
   *Why*: Runs `npm --prefix plugin ci`, `npm run typecheck:plugin`, `npm test`, and `npm run validate` on every PR and push to `main`, enabling branch protection.

### Adversarial Review Outcomes (Cycle 3)

- Fixed `xTicks` overflow when `uniqueSortedX.length > 6` by expanding `[xMin, xMax]` to the nice ticks and thinning clustered ticks (`thinXTicks`).
- Hardened `computeNiceTicks` with dynamic step-relative precision and bounded step escalation so `ticks[0] <= low`, `ticks.at(-1) >= high`, and all ticks are unique on high-offset/small-span and `targetCount=12` ranges.
- Added `pointerEvents="box-none"` on series overlays and `pointerEvents="none"` on grid/tick/label layers so earlier series stay tappable on React Native Web.
- Preserved `deltaTone` on `ComputedBar` and colored `bar.delta` in `BarView` via `resolveDeltaColor`.
- Rejected duplicate `series[].name` and conflicting `data` + `series` payloads in `ChartSpecSchema`; added vertical nudging and dynamic right padding for `endLabel`s; reused shared `normalizeAxis` in `ChartBlock`.
- Switched horizontal `FlowBlock` from wrapping rows (dangling connectors) to a centered horizontal `ScrollView`; removed `opacity: 0.65` on the editorial `Source` toggle and added `hitSlop={10}`.
- Added least-privilege `permissions: { contents: read }` and `concurrency` cancellation to `.github/workflows/ci.yml`.
- **Blind field-test fix (DeepSeek V4.1 Flash ` ```json ` fence)**: confirmed from the live Paseo timeline that `agent.open.before` worked on a blind B-tree prompt—Morpheus spontaneously emitted a 100% valid `openghost-explain` JSON object, but tagged the fence as ` ```json ` instead of ` ```openghost-explain `. Added an explicit `NEVER use \`\`\`json` instruction in `OPENGHOST_SYSTEM_PROMPT` and registered a strict `openghost-json-fallback` renderer (`detectOpenGhostJson`) that upgrades only unambiguous, exact-key OpenGhost payloads and returns `null` for all normal JSON.

---

## Cycle 4 — Data Science Charts (`histogram`/`heatmap`), Math Formatting, `ExplainBlock` Polish & Fixtures

- **Date**: 2026-12-30
- **Issue**: [#7](https://github.com/pyrevo/paseo-openghost/issues/7)
- **Branch**: `feat/cycle-4-ds-charts-math-polish`
- **Prerequisite completed**: Enabled GitHub Branch Protection on `main` (`strict: true`, required CI check `verify`, required PR, `dismiss_stale_reviews: true`, force-push & deletion disabled).

### Decisions & Rationale

1. **Align `ExplainBlock` inner `FLOW` with `FlowBlock`**  
   *Why*: Mobile screenshot review showed `ExplainBlock` rendered all flow nodes with neutral borders, unlike `FlowBlock`'s OpenGhost-style highlighted start/end nodes. Reusing `resolveFlowNodeEmphasis` and horizontal `ScrollView` with consistent `›` / `↓` connectors unifies both components.
2. **Add `histogram` and `heatmap` (`matrix`) to `openghost-chart`**  
   *Why*: Distributions, residual histograms, confusion matrices, and correlation matrices are daily data-science staples. Keeping them inside `openghost-chart` avoids introducing extra fence tags while validating strict `data` / `series` / `matrix` mutual exclusivity.
3. **Zero-dependency Unicode math formatter (`math-format.ts`)**  
   *Why*: Formats common LaTeX commands (`\frac`, `\sum`, `\partial`, Greek letters, `\hat`, `\bar`, subscripts/superscripts) into readable Unicode inside `ExplainBlock` with zero WASM/CDN overhead and full iOS/Android/Web safety.
4. **Anti-noise prompt guidance & real-provider regression fixture**  
   *Why*: Added `1-2 visual blocks` restraint for short answers in `OPENGHOST_SYSTEM_PROMPT` and captured the real DeepSeek B-tree JSON output in `tests/fixtures/deepseek-btree-explain.json` to guarantee long-term backward compatibility of `detectOpenGhostJson` and `parseExplainBlock`.

### Adversarial Review Outcomes (Cycle 4)

- Wrapped `HeatmapView` grid inside a horizontal `ScrollView` (`nestedScrollEnabled`) so 5–16 column matrices scroll cleanly on compact/mobile screens without clipping, while keeping the selected-cell detail and range footer visible.
- Fixed `HeatmapView` text contrast across light and dark themes by using `theme.colors.accentForeground` on high-intensity `accent` cells (`intensity >= 0.55`) and capping `statusDanger` overlay opacity at `0.42` (since `PluginTheme` has no `dangerForeground` token); rendered bare values inside cells and units in the footer/selected line.
- Fixed `formatMathExpression` regex boundaries (`(?![a-zA-Z])` instead of `\b` so `\sum_{i=1}^{n}` and `\beta_0` convert cleanly), guarded unbraced subscripts against corrupting snake_case identifiers (`y_true`, `cross_entropy`, `max_iter`, etc.), handled balanced outer `$` delimiters + `\$` unescaping, added Greek `\hat`/`\bar` support, and bounded iterative `\sqrt`/`\frac` passes for nested expressions.
- Added horizontal `ScrollView` (`nestedScrollEnabled`), `hitSlop={8}`, minimum touch target height, `statusDanger` + `"% of absolute total"` handling for negative bins, and `selectedBar.unit ?? spec.unit` formatting in `HistogramView`.
- Added `nestedScrollEnabled` to horizontal `ScrollView`s in `ExplainBlock` and `FlowBlock`, `accessibilityState={{ selected }}` on interactive chart controls, strict integer `parseSelectedIndex` guard across chart type switches, and finite-value/empty guards in `computeHeatmapLayout`.
- Synchronized Cycle 4 references in `README.md`, matrix dimension/non-negative histogram guidance in `OPENGHOST_SYSTEM_PROMPT`, and expanded TDD edge-case tests in `tests/unit/plugin-math.test.ts` and `tests/unit/plugin-chart.test.ts`.

### Field Tests (pre-merge, real provider)

- **Merged**: squash merge `f409751` (PR [#8](https://github.com/pyrevo/paseo-openghost/pull/8)); `feat/cycle-4-ds-charts-math-polish` deleted; issue #7 auto-closed.
- **Blind test** (fresh Paseo chat, `opencode-go/deepseek-v4.1-flash`, mode `morpheus`; prompt on a 3×3 confusion-matrix reading + log-loss with `y_true`/`y_pred`): Morpheus spontaneously emitted 2 blocks — `openghost-table` and `openghost-explain` — with correct fence tags (no ` ```json ` fence, fallback renderer not triggered). Both payloads pass `parseJsonBlock` against `TableSpecSchema` / `ExplainSpecSchema`; anti-noise guidance respected (2 blocks, clear prose); `y_true` preserved untouched by `formatMathExpression`; 4-node flow, 4 takeaways, 4 pitfalls.
- **Stress test** (fresh read-only session, same provider/mode, prompt requesting 3 explicit blocks): all three validated — `heatmap` 5×6 with `unit: "r"` and values in [-0.92, 1.00]; 8-bin signed-residual `histogram` including a zero bin and a negative bin (`statusDanger` path); Ridge `openghost-explain` whose raw `$$...$$` LaTeX expression was formatted to `L = (1) / (N) ∑ᵢ₌₁ⁿ (yᵢ - ŷᵢ)² + λ β₀² + (1) / (√(2π))`, with legend `y_true`/`y_pred`/`\hat{\theta}`/`X^T` rendered as `y_true`/`y_pred`/`θ̂`/`Xᵀ` and a 4-node flow. No repository files were modified by either test run.
- **Cosmetic note (non-blocking)**: `\frac{1}{N}` renders as `(1) / (N)` because of the parenthesised `\frac` substitution in `math-format.ts` — candidate polish for a future cycle.

---

## Cycle 5 — Math/Android Polish & `v0.1.0` Publishing Readiness

- **Date**: 2026-12-30
- **Issue**: [#10](https://github.com/pyrevo/paseo-openghost/issues/10)
- **Branch**: `feat/cycle-5-polish-publishing-v010`

### Decisions & Rationale

1. **Precedence-aware `\frac` formatting (`math-format.ts`)**  
   *Why*: Cycle 4's stress test rendered `\frac{1}{N}` as `(1) / (N)`. Tracking nesting depth for top-level operators omits redundant parentheses on atomic operands (`1/N`, `ŷᵢ/N`, `1/√(2π)`) while preserving precedence on compound/unary/nested expressions (`(a + b) / c`, `1 / (1 + e⁻ˣ)`, `(1/2) / N`). Added `x` superscript (`ˣ`) and expanded precomposed `HAT_MAP`/`BAR_MAP` mappings (`p̂`, `x̂`, and `x̄` have no precomposed Unicode codepoints and stay combining sequences, handled by the Android fallback).
2. **Android monospace combining-diacritic fallback (`ExplainBlock.tsx`)**  
   *Why*: Real Android screenshots showed `\hat{\theta}` (`θ\u0302`) clipping/dropping its combining circumflex under Android's default monospace font while precomposed `ŷ` rendered cleanly. Exported `hasCombiningDiacritic` and fell back to the default sans font only on Android when combining marks are present, with `1.5×` `lineHeight` on formula and legend rows.
3. **`v0.1.0` publishing readiness without mutating external registries**  
   *Why*: Prepared `plugin/package.json` (publishable MIT package, `version: "0.1.0"`, `repository.directory: "plugin"`, `publishConfig.access: "public"`), synced `plugin/package-lock.json`, copied `plugin/LICENSE`, refined `plugin/paseo-plugin.json`, added root `pack:plugin:check` (`cd plugin && npm pack --dry-run`), documented release steps in `docs/PUBLISHING.md`, and locked the tarball contract with integration tests. No `npm publish` or live daemon edits are run automatically.

### Adversarial Review Outcomes (Cycle 5)

- Grouped adjacent fractions/operands in `formatFraction` (`\frac{1}{2}\frac{3}{4}` → `(1/2)(3/4)`, `\frac{1}{2}x` → `(1/2)x`) so omitted parens never merge digits or create ambiguity.
- Guarded whitespace-only `\frac` operands (`if (!num || !den) return match;`) so `\frac{ }{ }` and `\frac{1}{   }` never emit bare slashes.
- Tightened `needsFractionParens` to treat negative depth and non-zero final depth as unbalanced (`\frac{(a + b}{c}` → `((a + b) / c`).
- Added `.normalize("NFC")` at entry to `formatMathExpression` so raw NFD inputs (e.g. `y\u0302`) normalize to precomposed characters; clarified comment in `ExplainBlock.tsx` to include `x̂`, `p̂`, `x̄`.
- Expanded `tests/unit/plugin-math.test.ts` and `tests/integration/plugin-contract.test.ts` (lockfile `name`/`license` parity, temp npm cache cleanup with `mkdtempSync`/`rmSync`, removed hardcoded `"0.1.0"` pin, added `server/prompt-hook.ts` and `ExplainBlock.tsx` inclusion + `package-lock.json`/`.gitignore` exclusion assertions).
- Pinned the `v0.1.0` tag folder URL in `docs/PUBLISHING.md` for `getpaseo/plugins` submissions and clarified `agent.open.before` prompt injection in `plugin/OVERVIEW.md`.
- *Known limitation*: arbitrary nested `{...}` inside superscripts (e.g. `e^{-\frac{x}{2}}`, `e^{-z}`) remain untouched by the `[^{}]+` regex and would require a small brace scanner in a future cycle.

---

## Cycle 5b — Pre-`v0.1.0` Field-Test Fix & Upstream Paseo Compat CI

- **Date**: 2026-12-31
- **Issue**: [#12](https://github.com/pyrevo/paseo-openghost/issues/12)
- **Branch**: `feat/pre-v010-xy-points-paseo-compat`

### Decisions & Rationale

1. **Accept `{ x, y }` chart points without requiring `value` (`plugin/shared/chart.ts`, `plugin/shared/prompt.ts`)**  
   *Why*: During English showcase screenshot capture on macOS, DeepSeek V4.1 Flash naturally emitted `{ x, y }` inside a multi-series `line` chart, failing validation on `series.0.data.0.value`. Both `ChartDatumSchema` and `SeriesPointSchema` now accept either finite `value` or finite `y` and normalize `value = value ?? y` (using nullish coalescing so `0` is preserved), while rejecting points missing both. Updated `OPENGHOST_SYSTEM_PROMPT` to document `y` or `value` and default short 2–5 node `openghost-flow` blocks to `horizontal`.
2. **Wider desktop `HeatmapView` labels (`plugin/client/components/ChartBlock.tsx`)**  
   *Why*: Desktop screenshot review showed medium snake_case feature names (e.g. `rows_scanned`) truncating slightly on macOS despite ample room. Widened desktop `labelWidth` (`84 → 96`) and `cellWidth` (`68 → 76`) while keeping compact/mobile dimensions unchanged inside the horizontal `ScrollView`.
3. **Separate upstream compatibility workflow (`.github/workflows/paseo-compat.yml`)**  
   *Why*: `ci.yml` validates only against the pinned `@getpaseo/plugin@0.23.2`. A separate weekly/manual workflow checks `npm view @getpaseo/plugin version`, installs newer releases ephemerally with `--no-save --no-package-lock` so `plugin/package-lock.json` stays untouched, runs `typecheck:plugin` and `npm test`, and opens a deduplicated GitHub issue on failure without blocking PR `verify` checks.

### Adversarial Review Outcomes (Cycle 5b)

- Hardened `.github/workflows/paseo-compat.yml`: dynamic backtick fence around log tails (so triple backticks from `OPENGHOST_SYSTEM_PROMPT` diffs never break issue markdown), grouped `npm ci`/`install`/`typecheck`/`test` inside `{ ... } 2>&1 | tee /tmp/paseo-compat.log` so `ERESOLVE` failures are captured, paginated `github.paginate` issue deduplication, and `set -o pipefail` + single-line validation on `npm view`.
- Unified `value` vs `y` precedence in `plugin/client/lib/chart-math.ts`: since `ChartDatumSchema` and `SeriesPointSchema` normalize `value = value ?? y`, coordinate plots now read canonical `pt.value` directly.
- Expanded edge-case tests in `tests/unit/plugin-chart.test.ts` (`null`/`±1e309` rejections, `{ label, y }` normalization on `bar`/`metric`/`histogram`, `computeMultiSeriesPlot` `value: 0` vs `y: 5` consistency), `tests/unit/plugin-json-autodetect.test.ts` (multi-series `{ x, y }`), and `tests/integration/plugin-contract.test.ts` (`github.paginate`, dynamic fence, version-agnostic `tsc --noEmit` title).
- Bundled 6 English showcase screenshots (3 dark desktop + 3 light mobile) in `plugin/assets/` with clean kebab-case names, wired them into `plugin/paseo-plugin.json` `media` (hero `desktop-flow-and-line-chart.png` first) and `plugin/package.json` `files` (`"assets/"`), ignored `.DS_Store` in `plugin/.gitignore`, and locked asset existence + tarball inclusion in `tests/integration/plugin-contract.test.ts`.

---

## Cycle 6 — `openghost-interactive` (`og-sim`): Explorable Parameter Sandboxes

- **Date**: 2026-12-31
- **Issue**: [#14](https://github.com/pyrevo/paseo-openghost/issues/14)
- **Branch**: `feat/cycle-6-openghost-interactive`

### Decisions & Rationale

1. **Zero-`eval` recursive-descent evaluator (`plugin/client/lib/expr-eval.ts`)**  
   *Why*: Explorable "what-if" widgets (DMR methylation ratios, Bayes updates, shrinkage `λ`, ROC thresholds) need live arithmetic without ever invoking `eval()`, `new Function()`, or external libraries. The parser caps length (`240`), token count (`128`), and nesting depth (`32`), checks exact function arity, rejects prototype keys, and returns `null` on singularities/overflows.
2. **Cross-platform sliders & steppers (`plugin/client/components/InteractiveBlock.tsx`)**  
   *Why*: Built strictly with React Native primitives (`View`, `Pressable`, `ScrollView`, `Text`) so identical controls work on macOS, Web, iOS, and Android. Pairs tappable track positioning (`locationX` / `offsetX`) with `−` / `+` steppers for precise mobile adjustments, dynamic comparison bars, preset pills, `Reset`, and live formula cards with the Android combining-diacritic fallback.
3. **Keep `plugin/package.json` at `0.1.0` during registry review**  
   *Why*: `getpaseo/plugins#8395` is currently reviewing tag `v0.1.0`; bumping the package version waits for Cycle 6's release tag (`v0.2.0`).

### Adversarial Review Outcomes (Cycle 6)

- Removed single-brace `{param}` fallback from `substituteFormulaTemplate` so LaTeX arguments (`\frac{1}{N}`, `\vec{v}`, `\tilde{p}`, `\mathrm{x}`) are never corrupted; wrapped negative `{{param}}` values before `^` as `(-5)` and after `^` as `{-5}` so `formatMathExpression` renders `(-5)²` and `10⁻⁵`.
- Fixed `ExprParser` depth accounting so precedence hand-offs do not consume recursion depth (nested parens/calls now support up to the true `MAX_DEPTH = 32` instead of failing at depth 7) and normalized `-0` to `0` on variable reads.
- Hardened `snapParamValue` to preserve exact `min`/`max` endpoints on uneven steps and use `toPrecision(12)` for tiny steps (`< 1e-12`); eliminated duplicate `JSON.parse` calls in `parseInteractiveBlock` while keeping `hasForbiddenPresetKey` active before Zod strips `__proto__`.
- Rejected empty `presets[].values: {}` in `InteractivePresetSchema`, added regression tests for `presets[].values` prototype keys (`__proto__`, `constructor`, `prototype`), uneven/tiny steps, depth 10/35, and LaTeX collision safety.
- Enhanced `InteractiveBlock` accessibility and mobile UX: added `accessibilityValue` + `accessibilityActions` (`increment`/`decrement`) on the slider track, bumped touch targets (`hitSlop={8}` on steppers, vertical `hitSlop` on tracks/pills), added a centered zero baseline for mixed positive/negative comparison bars, and keyed `<InteractiveContent key={input.code} />` for instant resets without stale renders.
- Updated `plugin/package.json` description and stale `"all 5"` test titles in `plugin-server-hook.test.ts` and `plugin-contract.test.ts`.
- Installed marketing showcase media pack in `plugin/assets/` (5 framed 1920×1080 slides with `slide-hero.png` as thumbnail showing all 6 pills and `slide-overview.png` updated to "Six renderers. One plugin.", `paseo-openghost-promo-15s.mp4`, and 3 light mobile screenshots), removed superseded raw desktop PNGs and the `.zip` archive, wired `plugin/paseo-plugin.json` `media`, and enforced Paseo media extensions + thumbnail-first + no `.zip` rules in `tests/integration/plugin-contract.test.ts`.

---

## Issue #16 — README Showcase & Accuracy Fixes

- **Date**: 2026-12-31
- **Issue**: [#16](https://github.com/pyrevo/paseo-openghost/issues/16)
- **Branch**: `docs/issue-16-readme-showcase-accuracy`

### Decisions & Rationale

1. **Replace misleading `"first-party"` claim with `"community Paseo plugin"`**  
   *Why*: `paseo-openghost` is built and maintained by `pyrevo`, not the Paseo team. Accurate authorship prevents confusion during registry review while preserving the separate security posture statement (`zero third-party runtime plugin dependencies`).
2. **Lead with showcase media & explicit `>= 0.23.2` + `v0.1.0` vs `main` install guidance**  
   *Why*: Visitors arriving from the registry listing previously saw text only, no Paseo version floor in `## Install`, and `--ref main` without explaining that tag `v0.1.0` (submission issue `getpaseo/plugins#8394`, review PR `getpaseo/plugins#8395`) predates `openghost-interactive`. Both commands are now documented side by side without leaving stale `"five renderers"` phrasing.
3. **Add a copy-pasteable `## Try It` section validated by tests**  
   *Why*: Includes both a short prompt (leveraging `agent.open.before`) and a minimal Ridge (L2) `openghost-interactive` JSON block that `tests/integration/plugin-contract.test.ts` parses and evaluates with `parseInteractiveBlock` + `computeInteractiveState` so documentation examples cannot drift from schemas.
4. **Collapse the Cycle 1 evaluation harness inside `<details>`**  
   *Why*: Keeps the public README focused as a product page while preserving contributor discoverability and keeping `tests/integration/catalog-and-cli.test.ts` synchronization checks passing verbatim.
5. **Leave `plugin/OVERVIEW.md` and `plugin/paseo-plugin.json` untouched**  
   *Why*: Explicitly scoped out in Issue #16 to avoid disturbing mandatory registry sections or store `media` ordering.

### Adversarial Review Outcomes (Issue #16)

- Clarified `getpaseo/plugins#8394` (submission issue) vs `getpaseo/plugins#8395` (review PR) above and separated client renderers from the server-side `agent.open.before` hook in `README.md`.
- Hardened the `README.md` contract tests in `tests/integration/plugin-contract.test.ts`: enforced GitHub Markdown blank lines around `<summary>`/`</details>`, verified `bars` and `formattedFormula` on the `## Try It` interactive example (plus anchored closing fences), checked `>= 0.23.2` + `\bdaemon\b` + `\bapp\b` + full GitHub install commands in `## Install`, required active Markdown link syntax for the promo video after stripping HTML comments, verified renderer IDs + aliases inside `## Visual Renderers`, and broadened the `first-party` / `five renderers` checks.

---

## Release `v0.2.0` — Version Bump & Release Docs Alignment

- **Date**: 2026-12-31
- **Issue**: [#18](https://github.com/pyrevo/paseo-openghost/issues/18)
- **Branch**: `release/v0.2.0`

### Decisions & Rationale

1. **Bump version in a dedicated PR before tagging `main`**  
   *Why*: With squash merges enabled on protected `main`, tagging a branch commit would point to an orphaned SHA. Preparing `0.2.0` in a PR lets us place the annotated `v0.2.0` tag directly on the merged `main` commit with zero post-tag drift.
2. **Keep `v0.1.0` tag and `getpaseo/plugins#8394` / `#8395` untouched**  
   *Why*: The initial registry submission is actively reviewing tag `v0.1.0` (`2b91c93`). Once `#8395` merges, the registry listing can be updated manually to `v0.2.0` (`openghost-interactive`, updated showcase media, and Issue #16 README fixes).
3. **Sync root `package.json`, `plugin/package.json`, `plugin/package-lock.json`, `README.md`, and `docs/PUBLISHING.md` via contract tests**  
   *Why*: Dynamic checks in `tests/integration/plugin-contract.test.ts` prevent future version drift across manifests, lockfiles, install commands, and publishing instructions.

### Adversarial Review Outcomes (Release `v0.2.0`)

- Updated `docs/PUBLISHING.md` contract test to match annotated `git tag -a v${version}` + full GitHub install and `tree/v${version}/plugin` URLs, plus negative checks against stale `v0.1.0` instructions.
- Removed the hardcoded `"0.2.0"` pin from `tests/integration/plugin-contract.test.ts` so all version parity checks stay genuinely dynamic against `plugin/package.json` (consistent with Cycle 5).
- Replaced brittle `\bv0.1.0\b` coupling in the `README.md` `## Install` test with a negative check forbidding `--ref v0.1.0`, and aligned `README.md` to cite both `getpaseo/plugins#8394` and review PR `#8395`.

---

## Cycle 7 — `openghost-interactive` 2.0: Live Parametric Curves & Threshold Badges

- **Date**: 2026-12-31
- **Issue**: [#20](https://github.com/pyrevo/paseo-openghost/issues/20)
- **Branch**: `feat/cycle-7-interactive-curves-thresholds`

### Decisions & Rationale

1. **Reusable compiled AST (`compileExpression` in `expr-eval.ts`)**  
   *Why*: Curves evaluate 40–60 samples per slider tick. Parsing once and reusing the AST avoids repeated tokenization/parsing while preserving length, token, depth, arity, and zero-`eval` guarantees.
2. **Backwards-compatible `plot` and `outputs[].thresholds`**  
   *Why*: Both additions are strictly optional so all existing `v0.2.0` `openghost-interactive` blocks keep rendering unchanged. `xVar` collisions with `params`, reserved names, inverted bounds, and `xVar` usage in `markerX` are rejected at parse time.
3. **1D parametric clipping & singularity gap breaks**  
   *Why*: Curves like `1 / x` or `log(x)` produce `null` singularities or large asymptote jumps; breaking segments at `null` and clipping against explicit `[yMin, yMax]` keeps every rendered segment cleanly inside the plot bounds without spurious cross-asymptote lines.
4. **Keep `plugin/package.json` at `0.2.0` until next release prep**  
   *Why*: Tag `v0.2.0` (`5dff47c`) was just cut on `main`; bumping to `0.3.0` waits for Cycle 7 merge and any follow-up screenshot/slide update.

### Adversarial Review Outcomes (Cycle 7)

- Hardened `resolvePlotYBounds` for single-sided `yMin`/`yMax`, out-of-range explicit bounds, all-null curves, and float64 extremes (`±1e308`), filtering ticks with span-relative epsilon instead of hardcoded `1e-12`.
- Hardened `clipSegmentToYBounds` against overflowing `dy` (`-1e308` to `+1e308` scaling), snapped clipped Y endpoints directly to `lo`/`hi`, and added a pole-jump heuristic skipping segments that straddle both clipped bounds with `|dy| > 2 * ySpan` (e.g., `1/x` with odd `steps`).
- Exported `compileInteractivePlot` and memoized it in `InteractivePlotView`, reused a single mutable `sampleScope` across samples, used `resolveMathFontFamily` on marker readouts for Android combining-diacritic safety, centered the marker hairline at `px - 0.5`, gave `yTicks` wrappers explicit absolute bounds, and culled overlapping `xTicks` on compact mobile widths.
- Simplified preset value lookup in the `README.md` contract test and added regression tests for single-sided bounds, overflowing `dy` clipping, huge constants, odd-step poles, and tiny domains.

---

## Issue #22 — Registry Approval Landed (`v0.2.0`)

- **Date**: 2026-12-31
- **Issue**: [#22](https://github.com/pyrevo/paseo-openghost/issues/22)
- **Branch**: `docs/issue-22-registry-approved`

### Decisions & Rationale

1. **Make `paseo plugin add pyrevo/paseo-openghost` the primary install command**  
   *Why*: [`getpaseo/plugins#8395`](https://github.com/getpaseo/plugins/pull/8395) merged on `2026-12-31` with `v0.2.0` (`5dff47ca4f4ecee91f05b4f3f76da0753c33e6a9`) approved and pinned in the official Paseo plugin registry. Pinned GitHub (`--ref v0.2.0`), `--ref main`, and local checkout commands remain below it as alternatives.
2. **Link the verified live registry listing in the `README.md` header**  
   *Why*: Verified `https://paseo.sh/plugins/pyrevo/paseo-openghost` returns `HTTP/2 200` and renders **Paseo OpenGhost**.
3. **Remove pending-review claims from active docs without rewriting dated diary history**  
   *Why*: Cleared stale `"currently reviewing v0.1.0"` wording in `README.md` and `docs/PUBLISHING.md` (locked by contract tests in `tests/integration/plugin-contract.test.ts`), while preserving dated historical entries in `docs/CONTEXT.md`.

### Adversarial Review Outcomes (Issue #22)

- Added a concise note above the `## Try It` example clarifying that live `plot` curves and `thresholds` badges are on `main` (shipping in `v0.3.0`), while registry `v0.2.0` renders sliders, bars, presets, and live formula.
- Tightened `tests/integration/plugin-contract.test.ts` to verify full install command ordering (`registry add` → pinned tag → `main` → local checkout), `approved` status and registry URL inside `## Install`, and replaced overly broad `will be updated to` with targeted pending-review phrases (`pending review`, `awaiting review`, `in review`).

---

## Issue #27 — Adaptive Chromatic Accent Fallback on Monochrome Host Themes

- **Date**: 2026-12-31
- **Issue**: [#27](https://github.com/pyrevo/paseo-openghost/issues/27)
- **Branch**: `fix/monochrome-accent-palette`

### Decisions & Rationale

1. **Preserve chromatic host accents, fall back only when monochrome**  
   *Why*: On macOS Desktop, Paseo's default dark theme uses white (`#ffffff`) as `theme.colors.accent`, making curves, bars, sliders, active presets, flow highlights, and positive heatmap cells appear monochrome. `plugin/client/lib/theme-colors.ts` detects achromatic colors (hex, `rgb`/`rgba`, `hsl`/`hsla`, `oklch`, named neutrals) and substitutes OpenGhost blue (`#4A9EF5` / `#0B1120` on dark, `#2563EB` / `#FFFFFF` on light), while keeping chromatic themes (e.g. Android green) untouched.
2. **Centralize accent/series/threshold resolution with paired `accentForeground`**  
   *Why*: Prevents mismatched contrast pairs (e.g., light text on bright fallback blue in `HeatmapView` and `TraceBlock` active step pills) and removes duplicated `resolveColor` helpers from components.

### Adversarial Review Outcomes (Issue #27)

- Added `pickReadableTextColor` (exact sRGB alpha compositing + WCAG contrast ratio check) in `theme-colors.ts` and wired it into `HeatmapView` so cell text stays legible at every opacity on both dark (`#4A9EF5`) and light (`#2563EB`) fallback accents.
- Migrated `TableBlock.tsx` (active sort column header + `"Row detail"` heading) to `resolveVisualAccent(theme).accent`, reused hoisted `accent` in `ExplainBlock.tsx`, and added a contract guard in `tests/integration/plugin-contract.test.ts` forbidding direct `theme.colors.accent` / `accentForeground` reads inside `plugin/client/components/`.
- Hardened `theme-colors.ts` CSS color parsing (alpha handling, `transparent` rejection, strict token validation, achromatic `hsl`/`oklch` lightness, `oklch` `%` chroma, `silver`/`lightgray`/`hsl`/`oklch` in `isLightSurface`, and IEC 61966-2-1 `0.04045` linearization constant).

---

## Issue #26 — Rename to Paseo Chalkblocks

- **Date**: 2026-12-31
- **Issue**: [#26](https://github.com/pyrevo/paseo-openghost/issues/26) (remains open until GitHub repo rename and `v0.3.0` registry listing)
- **Branch**: `refactor/issue-26-rename-chalkblocks`

### Decisions & Rationale

1. **Rename from Paseo OpenGhost to Paseo Chalkblocks**  
   *Why*: `ANDRETRIPOL/OpenGhost` reserves its name, design, and logo starting from v2.0.0. Renaming now (31 Dec 2026) respects the author's license terms while keeping an explicit factual credit line (`Inspired by [OpenGhost](https://github.com/ANDRETRIPOL/OpenGhost); this is an independent community plugin for Paseo.`) in both `README.md` and `plugin/OVERVIEW.md`.
2. **New primary `chalk-*` fence tags with permanent `openghost-*` / `og-*` aliases**  
   *Why*: Keeps every existing chat rendering unchanged forever while `CHALKBLOCKS_SYSTEM_PROMPT` teaches only the new `chalk-*` tags (`chalk-flow`, `chalk-chart`, `chalk-table`, `chalk-trace`, `chalk-explain`, `chalk-interactive`).
3. **Swap in the 7-slide + promo video Chalkblocks media pack**  
   *Why*: Replaced the 5 old slides and old promo video with the new 7-slide 1920×1080 gallery (`hero`, `flow-chart`, `heatmap`, `explain`, `interactive`, `overview`, `mobile`) and `paseo-chalkblocks-promo-15s.mp4` (in both `docs/media/` for README and `plugin/assets/` for the manifest/tarball). Removed the 3 raw vertical `mobile-light-*.jpg` entries from `manifest.media` while keeping the files on disk; deleted `paseo-chalkblocks-all-included.zip` without committing it.
4. **Update `plugin/OVERVIEW.md` for Cycle 7 features + credit line**  
   *Why*: Documents live parametric curves, marker readout, and threshold verdict badges in the `chalk-interactive` bullet alongside the exact OpenGhost credit line.
5. **Keep `package.json` and `plugin/package.json` at `0.2.0`**  
   *Why*: Version bump to `0.3.0`, `CHANGELOG.md`, and `v0.3.0` tag happen in Passo 4 (Issue #24) after the GitHub repo rename (Passo 3 human gate).

### Adversarial Review Outcomes (Issue #26)

- Tightened `CHALKBLOCKS_SYSTEM_PROMPT` negative regex to `/openghost|\bog-[a-z-]+/i`, added `OVERVIEW.md` checks for all 6 `chalk-*` tags + zero `paseo-openghost` / `Paseo OpenGhost` + line-anchored section ordering, and added negative check against old/unpublished `paseo.sh/plugins/pyrevo/*` URLs in `README.md`.
- Clarified `README.md` `plugin/assets/` bullet noting raw `mobile-light-*.jpg` screenshots stay on disk outside `manifest.media`.
- Noted that `docs/PUBLISHING.md` temporarily carries `v0.2.0` to stay synced with `package.json` until Passo 4 bumps both together to `v0.3.0` (do not re-tag `v0.2.0`).

---

## Release `v0.3.0` — Scope Freeze & Release Prep

- **Date**: 2027-01-01
- **Issue**: [#24](https://github.com/pyrevo/paseo-chalkblocks/issues/24) (remains open until `v0.3.0` tag and registry submission)
- **Branch**: `release/v0.3.0`

### Decisions & Rationale

1. **Repo rename completed (Step 3)**  
   *Why*: Renamed `pyrevo/paseo-openghost` → `pyrevo/paseo-chalkblocks` (HTTP 301 redirects confirmed, local `origin` updated, historical issue/PR URLs preserved).
2. **Bump `0.2.0` → `0.3.0` and add `CHANGELOG.md` + `CONTRIBUTING.md`**  
   *Why*: Scope is frozen with Cycle 7 live curves/threshold badges, monochrome accent fallback, and the Paseo Chalkblocks rename + 7-slide media pack. `docs/PUBLISHING.md` and `README.md` now align with `v0.3.0`.
3. **Tighten `CHALKBLOCKS_SYSTEM_PROMPT` against live `{{x}}` and `xVar` collision errors**  
   *Why*: During manual testing, DeepSeek emitted `x` as both a slider parameter and `plot.xVar` and wrapped `{{x}}` inside `expression`/`value`/`markerX`. Added explicit prompt wording (bare param names in expressions; `{{param}}` only in `formula`; `xVar` distinct from params) with zero schema change.

---

## Issue #31 — Two-Layer Scientific Color Architecture (`v0.3.1`)

- **Date**: 2027-01-01
- **Issue**: [#31](https://github.com/pyrevo/paseo-chalkblocks/issues/31)
- **Branch**: `feat/v0.3.1-two-layer-scientific-palette`

### Decisions & Rationale

1. **Separate host UI chrome from scientific data encoding**  
   *Why*: Replacing monochrome `theme.colors.accent` globally with blue (`PR #28`) fixed flat-white plots on macOS, but caused electric-blue bleed across UI chrome (sliders, active presets, `INTUITION` borders, trace highlights) while leaving two structural data-viz flaws: asymmetric `0.42` vs `0.85` heatmap opacity crushing negative correlations (`-0.71` vs `-0.62`), and potential color collisions on chromatic host skins (e.g. Android green `accent === statusSuccess`, or red skins turning diverging heatmaps red on both ends).
2. **Layer 1 (`resolveChromeAccent`, `resolveThresholdColor`) follows host tokens verbatim**  
   *Why*: Keeps every control, border, highlight, and verdict pill native to Paseo's skin (minimal white on macOS dark, green on Android, custom tokens on user themes).
3. **Layer 2 (`resolveSeriesColor`, `resolveHeatmapCellStyle`, `sampleHeatmapLegend`) uses appearance-aware scientific palettes**  
   *Why*: Okabe-Ito-inspired categorical colors keep `line`, `scatter`, `bar`, `histogram`, and `interactive` data readable and colorblind-safe on every skin (WCAG AA ≥ 4.5:1 text contrast on `surface0` and ≥ 3.0:1 non-text contrast on elevated surfaces). Heatmaps switch to symmetric 5-stop Coolwarm (dark) / RdBu (light) diverging ramps and monotonic Viridis (dark) / YlGnBu (light) sequential ramps with a pure React Native visual colorbar legend and guaranteed ≥ 4.5:1 text contrast on every cell (`#FFFFFF` vs `#000000`).
4. **Ship as patch release `v0.3.1` before finalizing `getpaseo/plugins#8436`**  
   *Why*: Cleanly preserves `v0.3.0` while letting reviewers and users adopt the improved palette immediately with zero new dependencies or permission changes.

### Adversarial Review Outcomes (Issue #31)

- Switched the dark heatmap text candidate in `resolveHeatmapCellStyle` from `#05070B` to `#000000`, fixing 6 light-ramp crossover points that dipped to `4.494`–`4.497:1` on a 1001-step sweep (now mathematically ≥ `4.58:1` across all sRGB colors).
- Handled constant heatmap matrices (`min === max`) in `HeatmapView` with a single solid swatch matching the cell color and a single label instead of a misleading gradient bar with duplicate endpoints.
- Fixed light diverging `scaleLabel` in `HeatmapView` to display `RdBu` on light themes and `Coolwarm` on dark themes.
- Hardened colorbar labels (`gap: 8`, `flexShrink: 1`, `numberOfLines={1}`, `formatNumber(0, spec.unit)` midpoint) and decorative accessibility attributes (`accessibilityElementsHidden`, `importantForAccessibility="no-hide-descendants"`).
- Scoped categorical contrast claims to `surface0` text (`>= 4.5:1`) and elevated-surface non-text marks (`>= 3.0:1`), expanded `tests/unit/plugin-theme-colors.test.ts` to 1001-step sweeps + elevated surfaces + `-Infinity`/fractional `steps`, and renamed leftover `visualAccent` in `TraceBlock.tsx` to `chromeAccent`.
- Replaced faint 1px `border` + glyph connectors in `FlowBlock.tsx` and `ExplainBlock.tsx` with 2px `foregroundMuted` shafts and border-triangle arrowheads (pure React Native `View`, zero font-baseline drift).

---

## Issue #33 — Hero Slide & `OVERVIEW.md` Refresh (`v0.3.2`)

- **Date**: 2027-01-01
- **Issue**: [#33](https://github.com/pyrevo/paseo-chalkblocks/issues/33)
- **Branch**: `docs/v0.3.2-hero-overview-refresh`

### Decisions & Rationale

1. **Supersede the planned `v0.3.1` registry update with `v0.3.2`**  
   *Why*: `getpaseo/plugins#8437` merged at `v0.3.0` (`653f47a`, score 4, live on `paseo.sh`) 6 minutes before `v0.3.1` was posted. Landing the refreshed hero slide and rewritten `plugin/OVERVIEW.md` as `v0.3.2` lets a single registry update ship both the `v0.3.1` two-layer scientific palette + flow arrows and the updated storefront presentation.
2. **Replace duplicate hero slide (`plugin/assets/slide-hero.png`)**  
   *Why*: The prior hero duplicated slide 2's B-tree/latency preview. The new 1920×1080 hero (`"Learn by touching the model."`, `01 / 07`) leads with the Interactive sigmoid calibration sandbox while keeping `plugin/paseo-plugin.json` `media` order untouched.
3. **Rewrite `plugin/OVERVIEW.md` for scientists and students first**  
   *Why*: Replaces the reviewer-catalog tone with the marimo-style reactive notebook framing, leading with `chalk-interactive`, explicit disciplines, `What you get` / `Why it is safe` / `Setup` structure, permanent legacy alias note, and explicit non-affiliation OpenGhost credit. Contract tests in `tests/integration/plugin-contract.test.ts` updated accordingly; zero renderer/code/schema/permission changes.

---

## Issue #35 — Reference Lines, Scatter Annotations & Volcano Pattern (`v0.4.0` Cycle 1)

- **Date**: 2027-01-01
- **Issue**: [#35](https://github.com/pyrevo/paseo-chalkblocks/issues/35)
- **Branch**: `feat/issue-35-reference-lines-volcano`

### Decisions & Rationale

1. **Optional `referenceLines` on `line` and `scatter` charts (`MAX_REFERENCE_LINES = 6`)**  
   *Why*: Unlocks volcano, ROC, and QC threshold lines without adding new renderers or breaking existing chart payloads. Rejecting `referenceLines` on `bar`/`histogram`/`metric`/`heatmap` keeps scope tight and explicit for Cycle 1.
2. **Omit out-of-domain reference lines instead of expanding axes silently**  
   *Why*: Prevents stray threshold specs from distorting the visual scale of the underlying data. Out-of-domain lines stay visible in the `Visual / Source` toggle and never mutate `xMin`/`xMax`/`yMin`/`yMax`.
3. **Pure React Native dashed lines (`computeDashOffsets`) & clamped label positioning**  
   *Why*: React Native `borderStyle: "dashed"` behaves inconsistently on Android. Rendering bounded dash segments (`MAX_DASH_SEGMENTS = 200`) with `pointerEvents="none"` works identically across desktop, web, iOS, and Android while keeping scatter dots tappable. Labels flip sides near plot edges, stagger on overlap, and clamp strictly inside the inner plot rectangle.
4. **Minimal scatter point annotations (`MAX_SCATTER_ANNOTATIONS = 12`) scoped to multi-series `scatter`**  
   *Why*: Uses existing optional `series[].data[].label` with quadrant-based offset and vertical collision nudging, keeping existing single-series `spec.data` scatter charts untouched and preventing label clutter by capping excess labels while preserving all data points. Right-margin `endLabel` is hidden only on annotated/thresholded scatter plots so volcano plots stay uncluttered and gain full horizontal plot width.
5. **Volcano as a canonical mixed-domain scatter example (no version bump)**  
   *Why*: Ships canonical fixture (`tests/fixtures/volcano-chart.json`), explicit prompt guidance, README example, and OVERVIEW update in the same PR. Version stays `0.3.2` until `v0.4.0` release prep; showcase slide follows once visually verified in Paseo.

### Adversarial Review Outcomes (Issue #35)

- Replaced fixed `maxWidth` distance checks and ping-pong collision loops with true interval overlap (`buildLabelObstacle` + `findBestLabelTop`) using estimated text width anchored by `align` and shared obstacles between reference line labels and scatter annotations (`LABEL_HEIGHT = 15`, `LABEL_ROW_STEP = 16`). Eliminates the phantom −100 px `CDK4` displacement at `360×230` (and −72 px at `260/220×190`) and duplicate `y`-ref / crowded-annotation stacking.
- Computed `hasActiveRefLines` in-domain before setting `padding.right` so all-out-of-domain `referenceLines` never shrink `padding.right` to `16px` and clip `endLabel`.
- Rejected explicit empty `referenceLines: []` on non-coordinate chart types (`spec.referenceLines !== undefined`, matching `matrix`).
- Rendered reference line `<Text>` labels in an overlay pass above `plot.series` (strokes stay behind series, both `pointerEvents="none"`), and scaled `effectiveDash` proportionally with stride on extreme spans.

---

## Issue #37 — Error Bars & Confidence Bands (`v0.4.0` Cycle 2)

- **Date**: 2027-01-02
- **Issue**: [#37](https://github.com/pyrevo/paseo-chalkblocks/issues/37)
- **Branch**: `feat/issue-37-error-bars-ci-bands`

### Decisions & Rationale

1. **Symmetric `error` and paired asymmetric `ciLow`/`ciHigh` on `bar`, `line`, and `scatter`**  
   *Why*: Supports both SD/SEM (`±error`) and bootstrap/quantile confidence intervals (`[ciLow, ciHigh]`) with strict mutual-exclusion and finite-bound validation while keeping `metric` and `histogram` explicitly rejected and all legacy payloads byte-identical.
2. **Shaded confidence bands default on `line`, with optional `band: false` for discrete whiskers**  
   *Why*: Lets users compare smooth ribbons against discrete vertical error bars side by side on the exact same dataset (per maintainer request) and gives authors a clean per-chart or per-series override. Isolated `line` points and `scatter` points always draw vertical whiskers with caps; `bar` draws horizontal whiskers scaled across `max(|value|, |low|, |high|)`.
3. **Pure React Native interpolated band slices (`computeConfidenceBandSlices`)**  
   *Why*: Zero SVG / zero dependencies across desktop, web, iOS, and Android. Handles reversed X order, gaps without uncertainty, and caps slices per segment (`maxSlicesPerSegment = 80`) with `+0.5` overlap clamped to `rightPt.px` so there are zero subpixel seams or overshoot.
4. **No version bump; `plugin/assets/slide-volcano.png` kept untracked**  
   *Why*: Version remains `0.3.2` and showcase slide updates stay deferred until `v0.4.0` release prep (Step 4).

### Adversarial Review Outcomes (Issue #37)

- Removed a duplicate confidence-band JSX render block in `ChartBlock.tsx` (which caused duplicate React keys, double opacity, and painted over lines/dots/labels), guarded by a contract test asserting exactly one `band-${sIdx}` render block.
- Moved `opacity: 0.18` from individual band slice `<View>`s to the parent band wrapper with `needsOffscreenAlphaCompositing` to eliminate darker vertical striping at `+0.5px` slice seams.
- Added `lowClipped` on `ComputedBar` to suppress misleading `0%` left end caps when a bar's uncertainty interval crosses zero (with a subtle footer note), aligned bar width and whisker precision (`0.1%`, no `2%` floor when `hasUncertainty`), and rendered a single cap for zero-error points.
- Enforced symmetric `error` span overflow checks in `validateUncertaintyFields`, tracked `start.index`/`end.index` in `coveredIndices`, removed redundant `drawWidth`, clarified `band` is `line`-only in `prompt.ts`, and added targeted regression tests.

---

## Issue #39 — 6-Series Okabe-Ito Palette & Role-Based WCAG Host-Accent Guard (`v0.4.0` Cycle 3)

- **Date**: 2027-01-02
- **Issue**: [#39](https://github.com/pyrevo/paseo-chalkblocks/issues/39)
- **Branch**: `feat/issue-39-a11y-okabe-ito-wcag-guard`

### Decisions & Rationale

1. **6-series colorblind-safe Okabe-Ito/Tol palette with order-independent slot assignment**  
   *Why*: Previously multi-series charts without explicit `color` cycled through semantic tokens (`accent`, `warning`, `success`, `danger`, `muted`), making the fourth series look like an alarm. `assignStableSeriesPaletteSlots` deduplicates normalized names and hashes them (FNV-1a 32-bit, sorted with deterministic linear probing) so 6 unique series get 6 distinct colors that remain reorder-stable for a fixed set of names (without cycling through `muted` or host `status*` tokens; `DARK_DATA_PALETTE.accent` aligned from `#56A8E8` to `#56B4E9` to match slot 0). Single-series charts default to primary accent blue. Verified with Viénot 1999 deuteranopia/protanopia/tritanopia simulation (`minDist >= 45` on both dark and light) and WCAG contrast (`>= 4.5:1` on `surface0`, `>= 3.0:1` on `surface2`).
2. **Role-based WCAG contrast guard on Layer-1 chromatic host accents (`resolveChromeAccent`)**  
   *Why*: Extreme custom Paseo skins (e.g., pale yellow on white, dark navy on black) become unreadable when trusted verbatim. Splitting by role (`"text"` → `4.5:1`, `"graphic"` → `3.0:1`) and evaluating against the actual enclosing surface (`surface0`, `surface1`, or `surface2`, with `oklch` conversion and translucent alpha compositing) preserves the skin's hue via lightness-only HSL adjustment while leaving normal chromatic and monochrome accents byte-identical. On mid-gray surfaces where one direction cannot reach the threshold, the higher-contrast direction is selected automatically.
3. **No version bump; `plugin/assets/slide-volcano.png` kept untracked**  
   *Why*: Version remains `0.3.2` until Step 4 (`v0.4.0` release prep).

### Adversarial Review Outcomes (Issue #39)

- Added optional `surface` parameter to `resolveChromeAccent(theme, role, surface)` and passed actual enclosing `surface1`/`surface2` at all call sites in `FlowBlock`, `ExplainBlock`, `TableBlock`, `TraceBlock`, and `InteractiveBlock` (preset pill border uses `"graphic"`).
- Added `oklchToRgb` and translucent `accent` alpha compositing (bailing out when `surface` alpha `< 1`) inside `resolveChromeAccent`.
- Deduplicated normalized names inside `assignStableSeriesPaletteSlots` so duplicate names always share one slot without shifting unrelated series, and tightened docs on reorder-stability for fixed sets + `#56A8E8 → #56B4E9` alignment.
- Moved `resolvePlotSeriesColor` below all imports in `ChartBlock.tsx`, kept single-series `spec.series` charts on primary accent blue when `s.color` is omitted, moved the 6-series slot test to its own `describe` block, tightened `midGray` contrast check to `>= 4.5`, and added tests for `surface2`, `oklch`, translucent `rgba`, and duplicate names.
- Colored right-edge `endLabel` values in `MultiSeriesCoordinateView` with each series' own `color` (WCAG AA >= 4.5:1 on `surface0` for all categorical/data palette slots; `"muted"` keeps `foregroundMuted`) instead of plain `theme.colors.foreground`, preserving the top legend for narrow/mobile widths.

---

## Issue #41 — Release Prep `v0.4.0` & Non-Compositional Bar Detail Fix

- **Date**: 2027-01-02
- **Issue**: [#41](https://github.com/pyrevo/paseo-chalkblocks/issues/41)
- **Branch**: `release/v0.4.0`

### Decisions & Rationale

1. **Resolve PR #38 visual review comment with zero new schema fields**  
   *Why*: Tapping `LightGBM` in `Model AUC ± SE` showed `"Share of absolute total: 26% • ±0.025"`, which is scientifically meaningless for non-compositional metrics. Added `isCompositionalBarLayout` and `formatBarSelectionDetail` in `plugin/client/lib/chart-math.ts` (suppressing share-of-total on uncertainty bars, signed negative values, intensive/rate/score/physical units including compound slash units, unitless `[0, 1]` scales summing `> 1.05`, single bars, and zero totals) without widening the JSON schema. Shows exact intervals (`Interval: low to high (±error)` / `Interval: low to high` / `Value: v (±0)`), `Value • Rank #k of N`, or `Share of total: X%` for genuine compositions.
2. **Expand `plugin/paseo-plugin.json` `"media"` to 10 entries without pixel-editing slides 1–6**  
   *Why*: Added `assets/slide-volcano.png` (`08`) and `assets/slide-uncertainty.png` (`09`) (both 1920×1080 RGB PNG, zero OpenGhost/version text). Existing slides 1–6 carry a subtle vertical grid behind `01 / 07`..`06 / 07`, so we intentionally avoided destructive pixel patching and kept them intact until source slides are re-exported without denominators.
3. **Promote live registry listing & bump `0.3.2` → `0.4.0`**  
   *Why*: `pyrevo/paseo-chalkblocks` is live on `paseo.sh`, so `README.md` now leads with `paseo plugin add pyrevo/paseo-chalkblocks` and links `https://paseo.sh/plugins/pyrevo/paseo-chalkblocks`. Version synced across `package.json`, `plugin/package.json`, `plugin/package-lock.json`, `CHANGELOG.md`, and `docs/PUBLISHING.md`. Tag `v0.4.0` and registry update submission remain gated on explicit maintainer confirmation.

### Adversarial Review Outcomes (Issue #41)

- Rejected composition and ranking when per-bar resolved units differ (`hasConsistentBarUnits`), prevented `bar.unit: ""` from overriding `spec.unit`, and added missing unit aliases (`percent`, `percentage`, `auroc`, `auprc`, `accuracy`, `acc`, `precision`, `recall`, `bleu`, `rouge`, `ppl`, `perplexity`, `loss`, `pts`, `points`, `mph`, `kph`, `rpm`).
- Guarded `HistogramView` tap details with `isCompositionalBarLayout(spec, layout)` and removed all `"absolute total"` wording from `ChartBlock.tsx` (enforced by regex contract test).
- Guarded `isCompositionalBarLayout` against non-finite `total` (`Infinity`), excluded non-finite values from ranking, formatted `unit` on both interval bounds (`Interval: 88% to 92% (±2%)`), rendered zero-width asymmetric CIs cleanly (`Interval: 0.5 to 0.5`), and updated `docs/PUBLISHING.md` section 4 wording for updating an existing live listing.

---

## Domain Glossary

- **Catalog**: The versioned JSON dataset (`presets/paseo-chalkblocks-catalog.json`) listing visual capabilities, candidate Paseo plugins, conflict rules, and curated profiles.
- **Capability Coverage**: Per-capability status for a profile—`full` (at least one plugin delivers it completely), `partial` (contributed incompletely, weighted `0.5` in percentage), or `gap` (uncovered).
- **Conflict Rule**: A machine-checked constraint between 2 or more plugins marked `error` (mutually exclusive, blocks install plans by default) or `warning` (overlapping behavior surfaced during planning).
- **Profile**: A named, reproducible subset of catalog plugins tailored to a specific workflow (`recommended-ds-chat`, `inline-genui-chat`, `minimal-inline-chat`).
- **Dry-Run Install Plan**: Shell-safe `paseo plugin add`, verify (`paseo plugin ls`), and rollback (`paseo plugin remove`) commands plus prerequisites generated without modifying the user's live daemon.
- **Visual Block**: A fenced JSON code block rendered interactively in chat by `paseo-chalkblocks` (`chalk-flow`, `chalk-chart`, `chalk-table`, `chalk-trace`, `chalk-explain`, or `chalk-interactive`, with permanent `openghost-*` and `og-*` aliases).
- **Interactive Sandbox (`openghost-interactive` / `og-sim`)**: An explorable in-chat widget combining sliders/steppers, preset pills, dynamic comparison bars, and live-evaluated math formulas.
- **Safe Expression Evaluator**: A bounded recursive-descent arithmetic parser (`expr-eval.ts`) that validates variables/arity and evaluates formulas with zero `eval()`, `new Function()`, or external runtime dependencies.
- **Streaming Fence (`closed`)**: Boolean passed by Paseo to `addCodeBlockRenderer`; `false` while the closing fence line has not arrived yet, preventing flicker or parse errors during streaming.
