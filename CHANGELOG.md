# Changelog

All notable changes to **Paseo Chalkblocks** (formerly *Paseo OpenGhost*) are documented in this file.

## `v0.4.0` — 2027-01-02

### Added
- **Reference lines & scatter point annotations** (#35 / PR #36): optional `referenceLines` (`MAX_REFERENCE_LINES = 6`, solid/dashed pure React Native segments with clamped, collision-avoided labels) on `line` and `scatter`, plus minimal scatter point annotations (`MAX_SCATTER_ANNOTATIONS = 12`) using `series[].data[].label` — unlocking Volcano / effect-size vs significance plots (`tests/fixtures/volcano-chart.json`).
- **Error bars & confidence bands** (#37 / PR #38): optional symmetric `error` or paired asymmetric `ciLow`/`ciHigh` on `bar`, `line`, and `scatter`; smooth parent-composited shaded confidence bands on `line` by default (`band: true`, `needsOffscreenAlphaCompositing`) with `band: false` for discrete whiskers; crossing-zero bar clipping guard (`lowClipped`); canonical fixture (`tests/fixtures/confidence-band-chart.json`).
- **6-series Okabe-Ito/Tol palette & role-based WCAG host-accent guard** (#39 / PR #40): colorblind-safe categorical palette with order-independent slot assignment per fixed set of series names (avoiding `muted` and host `status*` tokens), role-based contrast guard on chromatic host accents (`"text"` ≥ 4.5:1 / `"graphic"` ≥ 3.0:1 against enclosing `surface0`/`surface1`/`surface2`, with `oklch` and translucent alpha support), and series-colored right-edge `endLabel` values.
- **Expanded showcase media gallery** (`plugin/paseo-plugin.json`): added `assets/slide-volcano.png` (`08`) and `assets/slide-uncertainty.png` (`09`) for 10 total media entries (9 slides + 15s promo video).

### Fixed
- **Non-compositional `bar` tap detail** (PR #38 review follow-up): suppressed misleading `"Share of absolute total"` sub-captions when bar values carry uncertainty, signed values, intensive/rate/score/physical units, unitless `[0, 1]` scores summing `> 1.05`, single bars, or zero totals (`isCompositionalBarLayout` + `formatBarSelectionDetail`). Shows exact intervals (`Interval: low to high (±error)` or `Interval: low to high`), `Value • Rank #k of N`, or `Share of total: X%` when truly compositional.

## `v0.3.2` — 2027-01-01

*Docs and showcase media refresh only (no renderer, schema, or permission changes).*

### Changed
- **New hero slide** (`plugin/assets/slide-hero.png`): replaced the duplicated B-tree/latency preview with the Interactive sigmoid calibration showcase (`"Learn by touching the model."`, 1920×1080, `01 / 07`, manifest media order unchanged).
- **Store listing rewrite** (`plugin/OVERVIEW.md`): reframed around the marimo-in-chat science & learning positioning, leading with `chalk-interactive`, explicit cross-discipline audience, safety/setup sections, permanent legacy alias note, and non-affiliation OpenGhost credit line.

## `v0.3.1` — 2027-01-01

### Fixed
- **Two-layer scientific color architecture** (`plugin/client/lib/theme-colors.ts`): separated native host UI chrome (`resolveChromeAccent`, `resolveThresholdColor`) from scientific data encoding (`resolveSeriesColor`, `resolveHeatmapCellStyle`, `sampleHeatmapLegend`).
  - UI chrome (sliders, active presets, flow highlights, `INTUITION` borders, table sort headers, trace active lines, threshold verdict badges) once again follows the host theme's native accent verbatim — eliminating global electric-blue bleed on monochrome macOS dark themes.
  - Categorical data series and bars (`line`, `scatter`, `bar`, `histogram`, `interactive` curves/bars/outputs) use an appearance-aware, colorblind-safe Okabe-Ito-inspired palette independent of the host accent (WCAG AA ≥ 4.5:1 text contrast on `surface0` and ≥ 3.0:1 non-text contrast on elevated surfaces).
  - Heatmaps replace the asymmetric `0.42` vs `0.85` opacity overlay with symmetric 5-stop diverging ramps (Coolwarm dark / RdBu light) and monotonic sequential ramps (Viridis dark / YlGnBu light), paired with a pure React Native visual colorbar legend and WCAG AA ≥ 4.5:1 cell text contrast.
- **High-contrast flow connectors** (`FlowBlock.tsx`, `ExplainBlock.tsx`): replaced faint 1px `border` + tiny glyph connectors with 2px `foregroundMuted` shafts and border-triangle arrowheads (horizontal and vertical).

## `v0.3.0` — 2027-01-01

### Migration & Rename Note

This plugin has been renamed from **Paseo OpenGhost** (`pyrevo/paseo-openghost`) to **Paseo Chalkblocks** (`pyrevo/paseo-chalkblocks`) because `ANDRETRIPOL/OpenGhost` reserves its name, design, and logo starting from v2.0.0. Credit remains in `README.md` and `plugin/OVERVIEW.md` as an independent community plugin inspired by OpenGhost.

- **New package & registry slug**: `pyrevo/paseo-chalkblocks` (install via `paseo plugin add pyrevo/paseo-chalkblocks` once the new registry listing is live, or `paseo plugin install github:pyrevo/paseo-chalkblocks:plugin --ref v0.3.0`).
- **New primary fence tags**: `chalk-flow`, `chalk-chart`, `chalk-table`, `chalk-trace`, `chalk-explain`, `chalk-interactive`.
- **Permanent compatibility aliases**: existing `openghost-*` and `og-*` fence tags remain supported permanently so older chats keep rendering unchanged. The system prompt teaches only `chalk-*` tags.
- **GitHub redirects**: old `github.com/pyrevo/paseo-openghost` URLs redirect automatically to `github.com/pyrevo/paseo-chalkblocks`.

### Added
- **Live parametric curves & threshold verdict badges** in `chalk-interactive` (Cycle 7, PR #21): optional `plot` (1–3 curves, `steps` 4–60, optional `yMin`/`yMax` with overflow-safe clipping and pole-jump guard, live `markerX` intersection readout), `outputs[].thresholds` verdict pills, and reusable `compileExpression` AST evaluation.
- **Adaptive chromatic accent fallback** (`plugin/client/lib/theme-colors.ts`, PR #28): preserves chromatic host themes verbatim while applying high-contrast blue (`#4A9EF5` / `#0B1120` dark, `#2563EB` / `#FFFFFF` light) on monochrome host themes across all 7 UI components, plus WCAG sRGB alpha-composited `pickReadableTextColor` for `HeatmapView`.
- **Showcase media pack** (PR #29): 7 cohesive 1920×1080 slides (`hero`, `flow-chart`, `heatmap`, `explain`, `interactive`, `overview`, `mobile`) and `paseo-chalkblocks-promo-15s.mp4` (`docs/media/` + `plugin/assets/`).
- **Prompt syntax guard**: clarified `CHALKBLOCKS_SYSTEM_PROMPT` so models use bare parameter names in `expression`/`value`/`markerX` (never `{{...}}`) and keep `plot.xVar` distinct from parameter names.
- Added `CHANGELOG.md` and `CONTRIBUTING.md`.

### Changed
- Updated `plugin/OVERVIEW.md` with the OpenGhost credit link and Cycle 7 live curves / marker readout / threshold badge description.
- Renamed Cycle 1 evaluation harness identifiers and catalog file (`presets/paseo-chalkblocks-catalog.json`).

## `v0.2.0` — 2026-12-31

*Published under the previous name `pyrevo/paseo-openghost` (tag `v0.2.0` at `5dff47c`, approved in `getpaseo/plugins#8395`).*

### Added
- Sixth renderer **`openghost-interactive` (`og-sim`)**: explorable parameter sandboxes with sliders/steppers, preset pills, dynamic comparison bars, and live-evaluated math formulas powered by a safe pure recursive-descent parser (zero `eval`).
- Initial English showcase media pack (5 slides, 15s promo video, 3 light mobile screenshots).
- README showcase and accuracy fixes (#16), including `>= 0.23.2` requirement and validated `## Try It` example.

## `v0.1.0` — 2026-12-31

*Initial release published under the previous name `pyrevo/paseo-openghost` (tag `v0.1.0` at `2b91c93`).*

### Added
- Five cross-platform React Native fenced code-block renderers inside chat (`flow`, `chart` with `bar`/`histogram`/`line`/`scatter`/`heatmap`/`metric`, `table`, `trace`, `explain`) plus strict `json` fallback renderer and minimal `agent.open.before` prompt hook.
- Zero-dependency Unicode LaTeX math formatter (`math-format.ts`) with Android combining-diacritic fallback.
- GitHub Actions CI (`ci.yml`) and weekly upstream `@getpaseo/plugin` compatibility workflow (`paseo-compat.yml`).
- Cycle 1 catalog evaluation harness (`src/`, `presets/`, `docs/PLUGIN_EVALUATION.md`).
