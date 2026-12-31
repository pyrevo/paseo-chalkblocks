import {
  InteractiveSpecSchema,
  type InteractiveParam,
  type InteractiveSpec,
  type InteractiveThreshold,
  type ThresholdTone,
} from "../../shared/interactive.ts";
import type { SeriesColor } from "../../shared/chart.ts";
import {
  computeNiceTicks,
  formatNumber,
  normalizeAxis,
  type LineSegment,
  type PlotPadding,
} from "./chart-math.ts";
import {
  compileExpression,
  evaluateExpression,
  substituteFormulaTemplate,
  validateExpression,
} from "./expr-eval.ts";
import { formatMathExpression } from "./math-format.ts";
import type { ParseResult } from "./parse.ts";

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function hasForbiddenPresetKey(obj: unknown): boolean {
  if (typeof obj !== "object" || obj === null || Array.isArray(obj)) return false;
  const presets = (obj as Record<string, unknown>).presets;
  if (!Array.isArray(presets)) return false;
  for (const preset of presets) {
    if (typeof preset !== "object" || preset === null || Array.isArray(preset)) continue;
    const values = (preset as Record<string, unknown>).values;
    if (typeof values !== "object" || values === null || Array.isArray(values)) continue;
    for (const key of Object.keys(values)) {
      if (FORBIDDEN_KEYS.has(key)) return true;
    }
  }
  return false;
}

export function parseInteractiveBlock(raw: string): ParseResult<InteractiveSpec> {
  let rawJson: unknown;
  try {
    rawJson = JSON.parse(raw);
  } catch (err) {
    return {
      ok: false,
      error: `Invalid JSON: ${err instanceof Error ? err.message : "parse error"}`,
    };
  }

  if (hasForbiddenPresetKey(rawJson)) {
    return { ok: false, error: "Invalid block (presets): Forbidden prototype key detected." };
  }

  const zodResult = InteractiveSpecSchema.safeParse(rawJson);
  if (!zodResult.success) {
    const firstIssue = zodResult.error.issues[0];
    const path = firstIssue && firstIssue.path.length > 0 ? firstIssue.path.join(".") : "root";
    const message = firstIssue?.message ?? "Schema validation failed.";
    return { ok: false, error: `Invalid block (${path}): ${message}` };
  }

  const spec = zodResult.data;
  const paramNames = new Set(spec.params.map((p) => p.name));

  if (spec.bars) {
    for (const [idx, bar] of spec.bars.entries()) {
      if (typeof bar.value === "string") {
        const res = validateExpression(bar.value, paramNames);
        if (!res.ok) {
          return { ok: false, error: `Invalid block (bars.${idx}.value): ${res.error}` };
        }
      }
    }
  }

  for (const [idx, output] of spec.outputs.entries()) {
    const res = validateExpression(output.expression, paramNames);
    if (!res.ok) {
      return { ok: false, error: `Invalid block (outputs.${idx}.expression): ${res.error}` };
    }
  }

  if (spec.plot) {
    const xVar = spec.plot.xVar ?? "x";
    const curveVars = new Set([...paramNames, xVar]);
    for (const [idx, curve] of spec.plot.curves.entries()) {
      const res = validateExpression(curve.expression, curveVars);
      if (!res.ok) {
        return { ok: false, error: `Invalid block (plot.curves.${idx}.expression): ${res.error}` };
      }
    }
    if (typeof spec.plot.markerX === "string") {
      const res = validateExpression(spec.plot.markerX, paramNames);
      if (!res.ok) {
        return { ok: false, error: `Invalid block (plot.markerX): ${res.error}` };
      }
    }
  }

  return { ok: true, value: spec };
}

function countDecimals(step: number): number {
  if (!Number.isFinite(step) || Number.isInteger(step)) return 0;
  const text = step.toString().toLowerCase();
  const expIdx = text.indexOf("e-");
  if (expIdx >= 0) {
    const frac = text.slice(0, expIdx).split(".")[1]?.length ?? 0;
    const exp = Number(text.slice(expIdx + 2));
    return frac + (Number.isFinite(exp) ? exp : 0);
  }
  return text.split(".")[1]?.length ?? 0;
}

export function resolveParamStep(param: InteractiveParam): number {
  if (param.step !== undefined && param.step > 0 && Number.isFinite(param.step)) {
    return param.step;
  }
  const span = param.max - param.min;
  if (!Number.isFinite(span) || span <= 0) return 1;
  const rawStep = span / 100;
  const pow10 = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const scaled = rawStep / pow10;
  const nice = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10;
  return nice * pow10;
}

export function snapParamValue(raw: number, param: InteractiveParam): number {
  if (!Number.isFinite(raw)) return param.default;
  const step = resolveParamStep(param);
  const clamped = Math.min(param.max, Math.max(param.min, raw));
  // Preserve exact endpoints even when step does not evenly divide (max - min).
  if (clamped >= param.max) return param.max;
  if (clamped <= param.min) return param.min;
  const stepsFromMin = Math.round((clamped - param.min) / step);
  const snapped = param.min + stepsFromMin * step;
  const decimals = Math.max(countDecimals(step), countDecimals(param.min));
  const rounded =
    decimals > 12 ? Number(snapped.toPrecision(12)) : Number(snapped.toFixed(decimals));
  if (rounded >= param.max) return param.max;
  if (rounded <= param.min) return param.min;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function paramValueToRatio(value: number, param: InteractiveParam): number {
  const span = param.max - param.min;
  if (!Number.isFinite(value) || !Number.isFinite(span) || span <= 0) return 0;
  return Math.min(1, Math.max(0, (value - param.min) / span));
}

export function ratioToParamValue(ratio: number, param: InteractiveParam): number {
  if (!Number.isFinite(ratio)) return param.default;
  const clampedRatio = Math.min(1, Math.max(0, ratio));
  const raw = param.min + clampedRatio * (param.max - param.min);
  return snapParamValue(raw, param);
}

export function getDefaultParamValues(spec: InteractiveSpec): Record<string, number> {
  const out: Record<string, number> = {};
  for (const param of spec.params) {
    out[param.name] = param.default;
  }
  return out;
}

export function formatInteractiveValue(
  value: number | null,
  unit?: string,
  precision?: number,
): string {
  if (value === null || !Number.isFinite(value)) return "undefined";
  if (precision !== undefined) {
    const rawFixed = value.toFixed(precision);
    const normalized = Number(rawFixed) === 0 ? (0).toFixed(precision) : rawFixed;
    if (!unit) return normalized;
    const needsSpace = /^[a-zA-Z]{2,}/.test(unit);
    return needsSpace ? `${normalized} ${unit}` : `${normalized}${unit}`;
  }
  return formatNumber(Object.is(value, -0) ? 0 : value, unit);
}

export interface ComputedInteractiveBar {
  label: string;
  value: number | null;
  formattedValue: string;
  ratio: number;
  isNegative: boolean;
  color: SeriesColor;
}

export interface ComputedThresholdBadge {
  label: string;
  tone: ThresholdTone;
}

export interface ComputedInteractiveOutput {
  label: string;
  value: number | null;
  formattedValue: string;
  formattedFormula?: string;
  color: SeriesColor;
  threshold?: ComputedThresholdBadge;
}

export interface ComputedInteractiveState {
  bars: ComputedInteractiveBar[];
  outputs: ComputedInteractiveOutput[];
}

export function resolveOutputThreshold(
  value: number | null,
  thresholds?: readonly InteractiveThreshold[],
): ComputedThresholdBadge | undefined {
  if (value === null || !Number.isFinite(value) || !thresholds || thresholds.length === 0) {
    return undefined;
  }
  for (const rule of thresholds) {
    const aboveMin = rule.min === undefined || value >= rule.min;
    const belowMax = rule.max === undefined || value <= rule.max;
    if (aboveMin && belowMax) {
      return {
        label: rule.label,
        tone: rule.tone ?? "neutral",
      };
    }
  }
  return undefined;
}

function buildScope(
  spec: InteractiveSpec,
  values: Readonly<Record<string, number>>,
): Record<string, number> {
  const scope: Record<string, number> = {};
  for (const param of spec.params) {
    const current = Object.hasOwn(values, param.name) ? values[param.name] : undefined;
    scope[param.name] =
      current !== undefined && Number.isFinite(current) ? current : param.default;
  }
  return scope;
}

export function computeInteractiveState(
  spec: InteractiveSpec,
  values: Readonly<Record<string, number>>,
): ComputedInteractiveState {
  const scope = buildScope(spec, values);

  const rawBars = (spec.bars ?? []).map((bar) => {
    const value = typeof bar.value === "number" ? bar.value : evaluateExpression(bar.value, scope);
    return { bar, value };
  });

  const autoMax = rawBars.reduce((acc, entry) => {
    if (entry.value === null || !Number.isFinite(entry.value)) return acc;
    return Math.max(acc, Math.abs(entry.value));
  }, 0);

  const bars: ComputedInteractiveBar[] = rawBars.map(({ bar, value }) => {
    const scaleMax = bar.max ?? autoMax;
    const ratio =
      value === null || !Number.isFinite(scaleMax) || scaleMax <= 0
        ? 0
        : Math.min(1, Math.max(0, Math.abs(value) / scaleMax));
    const isNegative = value !== null && value < 0;
    return {
      label: bar.label,
      value,
      formattedValue: formatInteractiveValue(value, bar.unit, bar.precision),
      ratio,
      isNegative,
      color: isNegative ? "danger" : (bar.color ?? "accent"),
    };
  });

  const outputs: ComputedInteractiveOutput[] = spec.outputs.map((output) => {
    const value = evaluateExpression(output.expression, scope);
    const formattedFormula = output.formula
      ? formatMathExpression(substituteFormulaTemplate(output.formula, scope))
      : undefined;
    const threshold = resolveOutputThreshold(value, output.thresholds);
    return {
      label: output.label,
      value,
      formattedValue: formatInteractiveValue(value, output.unit, output.precision),
      ...(formattedFormula !== undefined ? { formattedFormula } : {}),
      color: output.color ?? "accent",
      ...(threshold !== undefined ? { threshold } : {}),
    };
  });

  return { bars, outputs };
}

export interface PlotSamplePoint {
  x: number;
  y: number | null;
}

export interface ComputedPlotCurve {
  name: string;
  color: SeriesColor;
  samples: PlotSamplePoint[];
  segments: LineSegment[];
}

export interface ComputedPlotMarkerPoint {
  name: string;
  color: SeriesColor;
  yValue: number;
  py: number;
  formattedY: string;
}

export interface ComputedPlotMarker {
  x: number;
  px: number;
  formattedX: string;
  points: ComputedPlotMarkerPoint[];
}

export interface ComputedInteractivePlot {
  xTicks: number[];
  yTicks: number[];
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  padding: PlotPadding;
  curves: ComputedPlotCurve[];
  marker: ComputedPlotMarker | null;
  hasFinitePoints: boolean;
}

const DEFAULT_CURVE_COLORS: readonly SeriesColor[] = ["accent", "warning", "success"];
const DEFAULT_INTERACTIVE_PLOT_PADDING: PlotPadding = {
  top: 12,
  right: 16,
  bottom: 24,
  left: 46,
};

function clipSegmentToYBounds(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  lo: number,
  hi: number,
): [number, number, number, number] | null {
  if (y1 < lo && y2 < lo) return null;
  if (y1 > hi && y2 > hi) return null;
  if (y1 === y2) {
    return y1 >= lo && y1 <= hi ? [x1, y1, x2, y2] : null;
  }

  // Scale down when (y2 - y1) overflows float64 (e.g. -1e308 to +1e308).
  const rawDy = y2 - y1;
  const scale = Number.isFinite(rawDy) ? 1 : 0.5;
  const sy1 = y1 * scale;
  const sy2 = y2 * scale;
  const slo = lo * scale;
  const shi = hi * scale;
  const dy = sy2 - sy1;
  if (!Number.isFinite(dy) || dy === 0) return null;

  let t0 = 0;
  let t1 = 1;
  let lowBoundHit: "lo" | "hi" | null = null;
  let highBoundHit: "lo" | "hi" | null = null;

  for (const [p, q, which] of [
    [-dy, sy1 - slo, "lo"],
    [dy, shi - sy1, "hi"],
  ] as const) {
    const r = q / p;
    if (p < 0) {
      if (r > t1) return null;
      if (r > t0) {
        t0 = r;
        lowBoundHit = which;
      }
    } else {
      if (r < t0) return null;
      if (r < t1) {
        t1 = r;
        highBoundHit = which;
      }
    }
  }
  if (t1 < t0) return null;

  const dx = x2 - x1;
  const cx1 = t0 === 0 ? x1 : x1 + t0 * dx;
  const cx2 = t1 === 1 ? x2 : x1 + t1 * dx;
  const cy1 =
    lowBoundHit === "lo" ? lo : lowBoundHit === "hi" ? hi : t0 === 0 ? y1 : y1 + t0 * (y2 - y1);
  const cy2 =
    highBoundHit === "lo" ? lo : highBoundHit === "hi" ? hi : t1 === 1 ? y2 : y1 + t1 * (y2 - y1);
  if (!Number.isFinite(cy1) || !Number.isFinite(cy2)) return null;
  return [cx1, cy1, cx2, cy2];
}

function expandAxisBound(value: number, direction: 1 | -1): number {
  const step = Math.max(1, Math.abs(value) * 0.25);
  const candidate = value + direction * step;
  if (Number.isFinite(candidate) && candidate !== value) return candidate;
  const fallback = value + direction * (Math.abs(value) * 0.01);
  if (Number.isFinite(fallback) && fallback !== value) return fallback;
  return direction > 0 ? Number.MAX_VALUE : -Number.MAX_VALUE;
}

function filterTicksWithinBounds(ticks: number[], min: number, max: number): number[] {
  const rawSpan = max - min;
  const eps = Number.isFinite(rawSpan)
    ? Math.abs(rawSpan) * 1e-9
    : Math.max(Math.abs(min), Math.abs(max)) * 1e-9;
  const filtered = ticks.filter((t) => t >= min - eps && t <= max + eps);
  return filtered.length >= 2 ? filtered : [min, max];
}

function resolvePlotYBounds(
  finiteY: number[],
  explicitMin: number | undefined,
  explicitMax: number | undefined,
): { yMin: number; yMax: number; yTicks: number[] } {
  const hasMin = explicitMin !== undefined;
  const hasMax = explicitMax !== undefined;
  const hasFinite = finiteY.length > 0;

  if (hasMin && hasMax) {
    return {
      yMin: explicitMin,
      yMax: explicitMax,
      yTicks: filterTicksWithinBounds(computeNiceTicks(explicitMin, explicitMax, 5), explicitMin, explicitMax),
    };
  }

  if (!hasFinite) {
    const yMin = hasMin ? explicitMin : hasMax ? expandAxisBound(explicitMax, -1) : 0;
    const yMax = hasMax ? explicitMax : hasMin ? expandAxisBound(explicitMin, 1) : 1;
    return { yMin, yMax, yTicks: [yMin, yMax] };
  }

  const autoLow = Math.min(...finiteY);
  const autoHigh = Math.max(...finiteY);

  let yMin: number;
  let yMax: number;
  if (hasMin) {
    yMin = explicitMin;
    yMax = autoHigh > yMin ? autoHigh : expandAxisBound(yMin, 1);
  } else if (hasMax) {
    yMax = explicitMax;
    yMin = autoLow < yMax ? autoLow : expandAxisBound(yMax, -1);
  } else {
    yMin = autoLow;
    yMax = autoHigh;
    if (yMin === yMax) {
      const pad = yMin === 0 ? 1 : Math.abs(yMin) * 0.25;
      const lo = yMin - pad;
      const hi = yMax + pad;
      if (Number.isFinite(lo) && Number.isFinite(hi) && hi > lo) {
        yMin = lo;
        yMax = hi;
      } else {
        const yTicks = [yMin];
        return { yMin, yMax: yMin, yTicks };
      }
    }
  }

  let yTicks = computeNiceTicks(yMin, yMax, 5);
  if (hasMin || hasMax) {
    if (!hasMin && yTicks[0] !== undefined && yTicks[0] < yMin) yMin = yTicks[0];
    if (!hasMax && yTicks[yTicks.length - 1] !== undefined && yTicks[yTicks.length - 1]! > yMax) {
      yMax = yTicks[yTicks.length - 1]!;
    }
    yTicks = filterTicksWithinBounds(yTicks, yMin, yMax);
  } else {
    yMin = yTicks[0] ?? yMin;
    yMax = yTicks[yTicks.length - 1] ?? yMax;
  }

  return { yMin, yMax, yTicks };
}

export interface CompiledPlotCurve {
  name: string;
  color: SeriesColor;
  evaluate: ((scope: Readonly<Record<string, number>>) => number | null) | null;
}

export interface CompiledInteractivePlot {
  xVar: string;
  curves: CompiledPlotCurve[];
  markerExpr: ((scope: Readonly<Record<string, number>>) => number | null) | null;
}

export function compileInteractivePlot(spec: InteractiveSpec): CompiledInteractivePlot | null {
  const plot = spec.plot;
  if (!plot) return null;
  const xVar = plot.xVar ?? "x";
  const paramNames = new Set(spec.params.map((p) => p.name));
  const curveVars = new Set([...paramNames, xVar]);
  const curves: CompiledPlotCurve[] = plot.curves.map((curve, idx) => {
    const color = curve.color ?? DEFAULT_CURVE_COLORS[idx % DEFAULT_CURVE_COLORS.length] ?? "accent";
    const compiled = compileExpression(curve.expression, curveVars);
    return { name: curve.name, color, evaluate: compiled.ok ? compiled.compiled.evaluate : null };
  });
  let markerExpr: ((scope: Readonly<Record<string, number>>) => number | null) | null = null;
  if (typeof plot.markerX === "string") {
    const compiledMarker = compileExpression(plot.markerX, paramNames);
    markerExpr = compiledMarker.ok ? compiledMarker.compiled.evaluate : null;
  }
  return { xVar, curves, markerExpr };
}

export function computeInteractivePlot(
  spec: InteractiveSpec,
  values: Readonly<Record<string, number>>,
  width: number,
  height: number,
  paddingOverride?: PlotPadding,
  precompiled?: CompiledInteractivePlot | null,
): ComputedInteractivePlot {
  const padding = paddingOverride ?? DEFAULT_INTERACTIVE_PLOT_PADDING;
  const plot = spec.plot;
  if (!plot) {
    return {
      xTicks: [0, 1],
      yTicks: [0, 1],
      xMin: 0,
      xMax: 1,
      yMin: 0,
      yMax: 1,
      padding,
      curves: [],
      marker: null,
      hasFinitePoints: false,
    };
  }

  const compiledPlot = precompiled ?? compileInteractivePlot(spec);
  if (!compiledPlot) {
    return {
      xTicks: [0, 1],
      yTicks: [0, 1],
      xMin: 0,
      xMax: 1,
      yMin: 0,
      yMax: 1,
      padding,
      curves: [],
      marker: null,
      hasFinitePoints: false,
    };
  }

  const scope = buildScope(spec, values);
  const { xVar, curves: compiledCurves, markerExpr } = compiledPlot;
  const steps = plot.steps ?? 40;
  const xMin = plot.xMin;
  const xMax = plot.xMax;
  const xSpan = xMax - xMin;
  const sampleScope: Record<string, number> = { ...scope };

  const finiteY: number[] = [];
  const sampledCurves = compiledCurves.map((curve) => {
    const samples: PlotSamplePoint[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const x = i === steps ? xMax : i === 0 ? xMin : xMin + (i / steps) * xSpan;
      sampleScope[xVar] = x;
      const y = curve.evaluate ? curve.evaluate(sampleScope) : null;
      if (y !== null && Number.isFinite(y)) {
        finiteY.push(y);
        samples.push({ x, y });
      } else {
        samples.push({ x, y: null });
      }
    }
    return { ...curve, samples };
  });

  const hasExplicitYMin = plot.yMin !== undefined;
  const hasExplicitYMax = plot.yMax !== undefined;
  const hasFinitePoints = finiteY.length > 0;
  const { yMin, yMax, yTicks } = resolvePlotYBounds(finiteY, plot.yMin, plot.yMax);

  const safeXTicks = filterTicksWithinBounds(computeNiceTicks(xMin, xMax, 5), xMin, xMax);

  const innerWidth = Math.max(1, width - padding.left - padding.right);
  const innerHeight = Math.max(1, height - padding.top - padding.bottom);

  const toPx = (x: number) => padding.left + normalizeAxis(x, xMin, xMax) * innerWidth;
  const toPy = (y: number) => padding.top + (1 - normalizeAxis(y, yMin, yMax)) * innerHeight;
  const shouldClipY = hasExplicitYMin || hasExplicitYMax;
  const ySpan = yMax - yMin;

  const curves: ComputedPlotCurve[] = sampledCurves.map((curve) => {
    const segments: LineSegment[] = [];
    for (let i = 0; i < curve.samples.length - 1; i += 1) {
      const a = curve.samples[i];
      const b = curve.samples[i + 1];
      if (!a || !b || a.y === null || b.y === null) continue;
      // Heuristic pole guard: skip segments that jump across the entire clipped Y range
      // from below yMin to above yMax (or vice versa) in a single step (e.g. 1/x with odd steps).
      if (shouldClipY && Number.isFinite(ySpan) && ySpan > 0) {
        const straddlesOpposite = (a.y < yMin && b.y > yMax) || (a.y > yMax && b.y < yMin);
        const jump = Math.abs(b.y - a.y);
        if (straddlesOpposite && (!Number.isFinite(jump) || jump > ySpan * 2)) {
          continue;
        }
      }
      let segX1 = a.x;
      let segY1 = a.y;
      let segX2 = b.x;
      let segY2 = b.y;
      if (shouldClipY) {
        const clipped = clipSegmentToYBounds(segX1, segY1, segX2, segY2, yMin, yMax);
        if (!clipped) continue;
        [segX1, segY1, segX2, segY2] = clipped;
      }
      const x1 = toPx(segX1);
      const y1 = toPy(segY1);
      const x2 = toPx(segX2);
      const y2 = toPy(segY2);
      const dx = x2 - x1;
      const dy = y2 - y1;
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) continue;
      segments.push({
        x1,
        y1,
        x2,
        y2,
        length: Math.hypot(dx, dy),
        angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
      });
    }
    return {
      name: curve.name,
      color: curve.color,
      samples: curve.samples,
      segments,
    };
  });

  let marker: ComputedPlotMarker | null = null;
  if (plot.markerX !== undefined) {
    const mx =
      typeof plot.markerX === "number" ? plot.markerX : markerExpr ? markerExpr(scope) : null;
    if (mx !== null && Number.isFinite(mx) && mx >= xMin && mx <= xMax) {
      sampleScope[xVar] = mx;
      const points: ComputedPlotMarkerPoint[] = [];
      for (const curve of compiledCurves) {
        const yVal = curve.evaluate ? curve.evaluate(sampleScope) : null;
        if (yVal === null || !Number.isFinite(yVal)) continue;
        if (shouldClipY && (yVal < yMin || yVal > yMax)) continue;
        points.push({
          name: curve.name,
          color: curve.color,
          yValue: yVal,
          py: toPy(yVal),
          formattedY: formatNumber(yVal, plot.unit),
        });
      }
      marker = {
        x: mx,
        px: toPx(mx),
        formattedX: formatNumber(mx),
        points,
      };
    }
  }

  return {
    xTicks: safeXTicks,
    yTicks,
    xMin,
    xMax,
    yMin,
    yMax,
    padding,
    curves,
    marker,
    hasFinitePoints,
  };
}
