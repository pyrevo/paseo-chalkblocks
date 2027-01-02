import {
  ChartSpecSchema,
  MAX_REFERENCE_LINES,
  MAX_SCATTER_ANNOTATIONS,
  type ChartDatum,
  type ChartSpec,
  type DeltaTone,
  type ReferenceLineAxis,
  type ReferenceLineStyle,
  type ReferenceLineTone,
  type SeriesColor,
} from "../../shared/chart.ts";
import { parseJsonBlock, type ParseResult } from "./parse.ts";
import { assignStableSeriesPaletteSlots } from "./theme-colors.ts";

export function parseChartBlock(raw: string): ParseResult<ChartSpec> {
  return parseJsonBlock(raw, ChartSpecSchema);
}

export function formatNumber(value: number, unit?: string): string {
  if (!Number.isFinite(value)) return String(value);
  let formatted: string;
  const abs = Math.abs(value);
  if (abs === 0) {
    formatted = "0";
  } else if (abs < 0.001 || abs >= 1e9) {
    formatted = value.toExponential(2);
  } else if (Number.isInteger(value)) {
    formatted = String(value);
  } else if (abs < 1e6) {
    formatted = Number(value.toPrecision(4)).toString();
  } else {
    formatted = value.toFixed(2).replace(/\.?0+$/, "");
  }
  if (!unit) return formatted;
  const needsSpace = /^[a-zA-Z]{2,}/.test(unit);
  return needsSpace ? `${formatted} ${unit}` : `${formatted}${unit}`;
}

export function resolveDeltaTone(delta: string, explicitTone?: DeltaTone): DeltaTone {
  if (explicitTone) return explicitTone;
  const trimmed = delta.trim();
  if (trimmed.startsWith("-") || trimmed.startsWith("−")) return "negative";
  if (trimmed.startsWith("+")) return "positive";
  return "neutral";
}

export interface UncertaintyInterval {
  low: number;
  high: number;
  symmetricError?: number;
}

export interface ConfidenceBandSlice {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function resolveUncertaintyBounds(
  value: number,
  error?: number,
  ciLow?: number,
  ciHigh?: number,
): UncertaintyInterval | undefined {
  if (!Number.isFinite(value)) return undefined;
  if (error !== undefined && Number.isFinite(error) && error >= 0) {
    const low = value - error;
    const high = value + error;
    if (Number.isFinite(low) && Number.isFinite(high)) {
      return { low, high, symmetricError: error };
    }
    return undefined;
  }
  if (
    ciLow !== undefined &&
    ciHigh !== undefined &&
    Number.isFinite(ciLow) &&
    Number.isFinite(ciHigh) &&
    ciLow <= value &&
    ciHigh >= value
  ) {
    return { low: ciLow, high: ciHigh };
  }
  return undefined;
}

export function formatUncertainty(interval: UncertaintyInterval, unit?: string): string {
  if (interval.symmetricError !== undefined) {
    return `±${formatNumber(interval.symmetricError, unit)}`;
  }
  return `[${formatNumber(interval.low, unit)}, ${formatNumber(interval.high, unit)}]`;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export interface ComputedBar {
  index: number;
  label: string;
  value: number;
  ratio: number;
  sharePercent: number;
  isNegative: boolean;
  group?: string;
  delta?: string;
  deltaTone?: DeltaTone;
  unit?: string;
  uncertainty?: UncertaintyInterval;
  lowRatio?: number;
  highRatio?: number;
  lowClipped?: boolean;
}

export interface BarLayout {
  min: number;
  max: number;
  total: number;
  hasUncertainty: boolean;
  bars: ComputedBar[];
}

export function computeBarLayout(spec: ChartSpec): BarLayout {
  const data = spec.data ?? [];
  if (data.length === 0) {
    return { min: 0, max: 0, total: 0, hasUncertainty: false, bars: [] };
  }

  const values = data.map((datum) => datum.value);
  const intervals = data.map((datum) =>
    resolveUncertaintyBounds(datum.value, datum.error, datum.ciLow, datum.ciHigh),
  );
  const hasUncertainty = intervals.some((u) => u !== undefined);

  const min = Math.min(...values);
  const max = Math.max(...values);
  const absValues = values.map((v) => Math.abs(v));
  const absMax = Math.max(...absValues, 0);
  let scaleMax = absMax;
  for (const interval of intervals) {
    if (!interval) continue;
    scaleMax = Math.max(scaleMax, Math.abs(interval.low), Math.abs(interval.high));
  }
  const total = values.reduce((acc, v) => acc + v, 0);
  const scaledAbsSum =
    absMax === 0 ? 0 : absValues.reduce((acc, v) => acc + v / absMax, 0);

  const bars: ComputedBar[] = data.map((datum, index) => {
    const ratio = scaleMax === 0 ? 0 : clamp01(Math.abs(datum.value) / scaleMax);
    const sharePercent =
      absMax === 0 || scaledAbsSum === 0 ? 0 : Math.round((Math.abs(datum.value) / absMax / scaledAbsSum) * 100);
    const uncertainty = intervals[index];
    let lowRatio: number | undefined;
    let highRatio: number | undefined;
    let lowClipped: boolean | undefined;
    if (uncertainty !== undefined && scaleMax > 0) {
      if (datum.value < 0) {
        lowClipped = uncertainty.high > 0;
        lowRatio = clamp01(Math.max(0, -uncertainty.high) / scaleMax);
        highRatio = clamp01(Math.max(0, -uncertainty.low) / scaleMax);
      } else {
        lowClipped = uncertainty.low < 0;
        lowRatio = clamp01(Math.max(0, uncertainty.low) / scaleMax);
        highRatio = clamp01(Math.max(0, uncertainty.high) / scaleMax);
      }
    } else if (uncertainty !== undefined) {
      lowRatio = 0;
      highRatio = 0;
      lowClipped = false;
    }
    return {
      index,
      label: datum.label,
      value: datum.value,
      ratio,
      sharePercent,
      isNegative: datum.value < 0,
      ...(datum.group !== undefined ? { group: datum.group } : {}),
      ...(datum.delta !== undefined ? { delta: datum.delta } : {}),
      ...(datum.deltaTone !== undefined ? { deltaTone: datum.deltaTone } : {}),
      ...(datum.unit !== undefined ? { unit: datum.unit } : {}),
      ...(uncertainty !== undefined ? { uncertainty, lowRatio, highRatio, lowClipped } : {}),
    };
  });

  return { min, max, total, hasUncertainty, bars };
}

const NON_COMPOSITIONAL_BAR_UNITS = new Set([
  "%",
  "pct",
  "percent",
  "percentage",
  "pp",
  "bps",
  "pts",
  "points",
  "auc",
  "auroc",
  "auprc",
  "roc",
  "f1",
  "accuracy",
  "acc",
  "precision",
  "recall",
  "bleu",
  "rouge",
  "ppl",
  "perplexity",
  "loss",
  "r",
  "r2",
  "r²",
  "p",
  "p-value",
  "ms",
  "s",
  "sec",
  "ns",
  "us",
  "μs",
  "µs",
  "min",
  "hr",
  "h",
  "°c",
  "°f",
  "c",
  "f",
  "k",
  "db",
  "hz",
  "khz",
  "mhz",
  "ghz",
  "fps",
  "mph",
  "kph",
  "rpm",
  "mb/s",
  "gb/s",
  "kb/s",
  "req/s",
  "ops/s",
  "qps",
  "rps",
  "nats",
  "bits",
  "log-loss",
  "logloss",
  "rmse",
  "mae",
  "mse",
  "score",
  "ratio",
  "rate",
  "index",
  "idx",
  "fold",
  "log2fc",
  "z",
  "sd",
  "se",
  "sem",
]);

function isNonCompositionalUnit(unit?: string): boolean {
  if (!unit) return false;
  const norm = unit.trim().toLowerCase();
  return NON_COMPOSITIONAL_BAR_UNITS.has(norm) || norm.includes("/");
}

function hasConsistentBarUnits(spec: ChartSpec, layout: BarLayout): boolean {
  const units = new Set(
    layout.bars.map((b) => (b.unit || spec.unit || "").trim().toLowerCase()),
  );
  return units.size <= 1;
}

export function isCompositionalBarLayout(spec: ChartSpec, layout: BarLayout): boolean {
  if (
    layout.bars.length < 2 ||
    layout.hasUncertainty ||
    layout.min < 0 ||
    !Number.isFinite(layout.total) ||
    !(layout.total > 0)
  ) {
    return false;
  }
  if (!hasConsistentBarUnits(spec, layout)) {
    return false;
  }
  if (isNonCompositionalUnit(spec.unit) || layout.bars.some((b) => isNonCompositionalUnit(b.unit))) {
    return false;
  }
  if (layout.max <= 1 && layout.total > 1.05) {
    return false;
  }
  return true;
}

export function formatBarSelectionDetail(
  bar: ComputedBar,
  layout: BarLayout,
  spec: ChartSpec,
): string {
  const unit = bar.unit || spec.unit;
  const parts: string[] = [];
  if (bar.uncertainty) {
    if (bar.uncertainty.low === bar.uncertainty.high && bar.uncertainty.symmetricError !== undefined) {
      parts.push(`Value: ${formatNumber(bar.value, unit)} (${formatUncertainty(bar.uncertainty, unit)})`);
    } else {
      const rangeStr = `Interval: ${formatNumber(bar.uncertainty.low, unit)} to ${formatNumber(bar.uncertainty.high, unit)}`;
      if (bar.uncertainty.symmetricError !== undefined) {
        parts.push(`${rangeStr} (${formatUncertainty(bar.uncertainty, unit)})`);
      } else {
        parts.push(rangeStr);
      }
    }
  } else if (isCompositionalBarLayout(spec, layout)) {
    parts.push(`Share of total: ${bar.sharePercent}%`);
  } else {
    parts.push(`Value: ${formatNumber(bar.value, unit)}`);
    if (layout.bars.length >= 2 && Number.isFinite(bar.value) && hasConsistentBarUnits(spec, layout)) {
      const comparable = layout.bars.filter((b) => Number.isFinite(b.value));
      if (comparable.length >= 2) {
        const rank = 1 + comparable.filter((b) => b.value > bar.value).length;
        parts.push(`Rank #${rank} of ${comparable.length}`);
      }
    }
  }
  if (bar.group) {
    parts.push(`Group: ${bar.group}`);
  }
  return parts.join(" • ");
}

export interface ScatterPoint {
  index: number;
  datum: ChartDatum;
  xValue: number;
  yValue: number;
  px: number;
  py: number;
}

export interface LineSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  length: number;
  angleDeg: number;
}

export interface ScatterLayout {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  points: ScatterPoint[];
  segments: LineSegment[];
}

export function normalizeAxis(value: number, min: number, max: number): number {
  const span = max - min;
  if (span === 0) return 0.5;
  if (Number.isFinite(span)) {
    return (value - min) / span;
  }
  const halfMin = min / 2;
  const halfMax = max / 2;
  const halfSpan = halfMax - halfMin;
  if (halfSpan === 0 || !Number.isFinite(halfSpan)) return 0.5;
  return (value / 2 - halfMin) / halfSpan;
}

export function computeScatterPoints(
  spec: ChartSpec,
  width: number,
  height: number,
  padding = 16,
): ScatterLayout {
  const data = spec.data ?? [];
  if (data.length === 0) {
    return { xMin: 0, xMax: 0, yMin: 0, yMax: 0, points: [], segments: [] };
  }

  const rawPoints = data.map((datum, index) => ({
    index,
    datum,
    xValue: datum.x ?? index,
    yValue: datum.value,
  }));

  const xValues = rawPoints.map((p) => p.xValue);
  const yValues = rawPoints.map((p) => p.yValue);
  const xMin = Math.min(...xValues);
  const xMax = Math.max(...xValues);
  const yMin = Math.min(...yValues);
  const yMax = Math.max(...yValues);

  const innerWidth = Math.max(1, width - padding * 2);
  const innerHeight = Math.max(1, height - padding * 2);

  const points: ScatterPoint[] = rawPoints.map((p) => {
    const xNorm = normalizeAxis(p.xValue, xMin, xMax);
    const yNorm = normalizeAxis(p.yValue, yMin, yMax);
    return {
      ...p,
      px: padding + xNorm * innerWidth,
      py: padding + (1 - yNorm) * innerHeight,
    };
  });

  const segments: LineSegment[] = [];
  if (spec.type === "line" && points.length >= 2) {
    for (let i = 0; i < points.length - 1; i += 1) {
      const start = points[i];
      const end = points[i + 1];
      if (!start || !end) continue;
      const dx = end.px - start.px;
      const dy = end.py - start.py;
      segments.push({
        x1: start.px,
        y1: start.py,
        x2: end.px,
        y2: end.py,
        length: Math.hypot(dx, dy),
        angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
      });
    }
  }

  return { xMin, xMax, yMin, yMax, points, segments };
}

function niceStep(rawStep: number): number {
  const exponent = Math.floor(Math.log10(rawStep));
  const magnitude = 10 ** exponent;
  const fraction = rawStep / magnitude;
  let niceFraction: number;
  if (fraction <= 1) {
    niceFraction = 1;
  } else if (fraction <= 2) {
    niceFraction = 2;
  } else if (fraction <= 2.5) {
    niceFraction = 2.5;
  } else if (fraction <= 5) {
    niceFraction = 5;
  } else {
    niceFraction = 10;
  }
  return niceFraction * magnitude;
}

function cleanTickValue(raw: number, step: number): number {
  if (Math.abs(raw) < step * 1e-9) return 0;
  const maxAbs = Math.max(Math.abs(raw), step);
  const sigFigs = Math.min(15, Math.max(6, Math.ceil(Math.log10(maxAbs / step)) + 2));
  return Number(raw.toPrecision(sigFigs));
}

export function computeNiceTicks(min: number, max: number, targetCount = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return [0, 1];
  }
  const low = Math.min(min, max);
  const high = Math.max(min, max);
  const count = Math.max(2, Math.min(12, Math.trunc(targetCount)));
  const span = high - low;

  if (span === 0) {
    if (low === 0) return [0, 1];
    const pad = Math.abs(low) * 0.5;
    if (!Number.isFinite(low - pad) || !Number.isFinite(low + pad)) {
      return [low];
    }
    return [low - pad, low, low + pad];
  }

  if (!Number.isFinite(span)) {
    return [low, 0, high];
  }

  let step = niceStep(span / (count - 1));
  if (!Number.isFinite(step) || step <= 0) {
    return [low, high];
  }

  // Ensure the tick sequence always covers [low, high] within the 12-tick cap.
  let niceMin = Math.floor(low / step) * step;
  let niceMax = Math.ceil(high / step) * step;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const stepsNeeded = Math.round((niceMax - niceMin) / step);
    if (Number.isFinite(stepsNeeded) && stepsNeeded <= 11) break;
    const nextStep = niceStep(step * 1.5);
    if (!Number.isFinite(nextStep) || nextStep <= step) {
      return [low, high];
    }
    step = nextStep;
    niceMin = Math.floor(low / step) * step;
    niceMax = Math.ceil(high / step) * step;
  }

  const ticks: number[] = [];
  for (let i = 0; i < 12; i += 1) {
    const raw = niceMin + i * step;
    if (!Number.isFinite(raw)) break;
    const cleaned = cleanTickValue(raw, step);
    if (ticks[ticks.length - 1] !== cleaned) {
      ticks.push(cleaned);
    }
    if (raw >= niceMax - step * 1e-9) break;
  }

  if (ticks.length >= 2 && (ticks[0] ?? Infinity) <= low && (ticks[ticks.length - 1] ?? -Infinity) >= high) {
    return ticks;
  }
  return [low, high];
}

export interface PlotPadding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface MultiSeriesPoint {
  index: number;
  label: string;
  xValue: number;
  yValue: number;
  px: number;
  py: number;
  uncertainty?: UncertaintyInterval;
  lowPy?: number;
  highPy?: number;
  showWhisker?: boolean;
}

export interface ComputedSeries {
  name: string;
  color: SeriesColor;
  explicitColor?: SeriesColor;
  paletteSlot: number;
  points: MultiSeriesPoint[];
  segments: LineSegment[];
  bandSlices: ConfidenceBandSlice[];
  endPoint: MultiSeriesPoint | undefined;
  endLabel: string;
  endLabelY: number;
}

export function computeConfidenceBandSlices(
  points: readonly MultiSeriesPoint[],
  stepPx = 3,
  maxSlicesPerSegment = 80,
): { slices: ConfidenceBandSlice[]; coveredIndices: Set<number> } {
  const slices: ConfidenceBandSlice[] = [];
  const coveredIndices = new Set<number>();
  if (
    points.length < 2 ||
    !Number.isFinite(stepPx) ||
    stepPx <= 0 ||
    !Number.isFinite(maxSlicesPerSegment) ||
    maxSlicesPerSegment < 1
  ) {
    return { slices, coveredIndices };
  }
  const safeMaxSlices = Math.max(1, Math.trunc(maxSlicesPerSegment));

  for (let i = 0; i < points.length - 1; i += 1) {
    const start = points[i];
    const end = points[i + 1];
    if (
      !start ||
      !end ||
      start.lowPy === undefined ||
      start.highPy === undefined ||
      end.lowPy === undefined ||
      end.highPy === undefined ||
      !Number.isFinite(start.px) ||
      !Number.isFinite(end.px) ||
      !Number.isFinite(start.lowPy) ||
      !Number.isFinite(start.highPy) ||
      !Number.isFinite(end.lowPy) ||
      !Number.isFinite(end.highPy)
    ) {
      continue;
    }

    const leftPt = start.px <= end.px ? start : end;
    const rightPt = start.px <= end.px ? end : start;
    const segWidth = rightPt.px - leftPt.px;
    if (segWidth <= 0) continue;

    coveredIndices.add(start.index);
    coveredIndices.add(end.index);

    const sliceWidth = Math.max(stepPx, segWidth / safeMaxSlices);
    for (
      let x = leftPt.px, count = 0;
      x < rightPt.px && count < safeMaxSlices;
      x += sliceWidth, count += 1
    ) {
      const drawWidth = Math.min(sliceWidth + 0.5, rightPt.px - x);
      if (drawWidth <= 0) break;
      const midX = x + Math.min(sliceWidth, rightPt.px - x) * 0.5;
      const t = Math.min(1, Math.max(0, (midX - leftPt.px) / segWidth));
      const topPy = (leftPt.highPy ?? 0) + ((rightPt.highPy ?? 0) - (leftPt.highPy ?? 0)) * t;
      const botPy = (leftPt.lowPy ?? 0) + ((rightPt.lowPy ?? 0) - (leftPt.lowPy ?? 0)) * t;
      if (!Number.isFinite(topPy) || !Number.isFinite(botPy)) continue;
      slices.push({
        left: x,
        top: Math.min(topPy, botPy),
        width: drawWidth,
        height: Math.max(1, Math.abs(botPy - topPy)),
      });
    }
  }

  return { slices, coveredIndices };
}

export interface DashSegment {
  offset: number;
  length: number;
}

const MAX_DASH_SEGMENTS = 200;

export function computeDashOffsets(
  spanPx: number,
  dashLength = 5,
  gapLength = 4,
): DashSegment[] {
  if (
    !Number.isFinite(spanPx) ||
    spanPx <= 0 ||
    !Number.isFinite(dashLength) ||
    dashLength <= 0 ||
    !Number.isFinite(gapLength) ||
    gapLength < 0
  ) {
    return [];
  }
  const baseStride = dashLength + gapLength;
  const stride =
    spanPx / baseStride > MAX_DASH_SEGMENTS ? spanPx / MAX_DASH_SEGMENTS : baseStride;
  const scale = stride / baseStride;
  const effectiveDash = Math.min(dashLength * scale, stride);
  const segments: DashSegment[] = [];
  for (let offset = 0; offset < spanPx && segments.length < MAX_DASH_SEGMENTS; offset += stride) {
    const length = Math.min(effectiveDash, spanPx - offset);
    if (length > 0) {
      segments.push({ offset, length });
    }
  }
  return segments;
}

export interface ComputedReferenceLineLabel {
  text: string;
  left: number;
  top: number;
  maxWidth: number;
  align: "left" | "right";
}

export interface ComputedReferenceLine {
  index: number;
  axis: ReferenceLineAxis;
  value: number;
  tone: ReferenceLineTone;
  style: ReferenceLineStyle;
  positionPx: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label?: ComputedReferenceLineLabel;
}

export interface ComputedScatterAnnotation {
  seriesIndex: number;
  pointIndex: number;
  text: string;
  left: number;
  top: number;
  maxWidth: number;
  align: "left" | "right";
}

export interface MultiSeriesPlot {
  xTicks: number[];
  yTicks: number[];
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  padding: PlotPadding;
  series: ComputedSeries[];
  referenceLines: ComputedReferenceLine[];
  annotations: ComputedScatterAnnotation[];
}

const DEFAULT_SERIES_COLORS: readonly SeriesColor[] = [
  "accent",
  "warning",
  "success",
  "danger",
  "muted",
];

interface LabelObstacle {
  xStart: number;
  xEnd: number;
  yStart: number;
  yEnd: number;
}

const LABEL_HEIGHT = 15;
const LABEL_ROW_STEP = 16;

function clampRect(val: number, min: number, max: number): number {
  return Math.min(Math.max(min, max), Math.max(min, val));
}

function estimateTextWidth(text: string, maxWidth: number): number {
  return Math.min(maxWidth, Math.max(12, Math.ceil(text.length * 6.5) + 4));
}

function buildLabelObstacle(
  left: number,
  top: number,
  maxWidth: number,
  align: "left" | "right",
  text: string,
): LabelObstacle {
  const estW = estimateTextWidth(text, maxWidth);
  const xStart = align === "right" ? left + maxWidth - estW : left;
  return {
    xStart,
    xEnd: xStart + estW,
    yStart: top,
    yEnd: top + LABEL_HEIGHT,
  };
}

function findBestLabelTop(
  initialTop: number,
  left: number,
  maxWidth: number,
  align: "left" | "right",
  text: string,
  plotTop: number,
  plotBottom: number,
  obstacles: readonly LabelObstacle[],
  preferDown: boolean,
): number {
  const maxTop = Math.max(plotTop, plotBottom - LABEL_HEIGHT);
  const base = clampRect(initialTop, plotTop, maxTop);
  const maxSteps = Math.max(1, Math.ceil((maxTop - plotTop) / LABEL_ROW_STEP) + 1);
  const candidates: number[] = [base];
  for (let step = 1; step <= maxSteps; step += 1) {
    const first = base + (preferDown ? 1 : -1) * step * LABEL_ROW_STEP;
    const second = base + (preferDown ? -1 : 1) * step * LABEL_ROW_STEP;
    if (first >= plotTop && first <= maxTop) candidates.push(first);
    if (second >= plotTop && second <= maxTop) candidates.push(second);
  }
  candidates.push(plotTop, maxTop);

  let bestTop = base;
  let bestOverlapArea = Infinity;
  for (const candidateTop of candidates) {
    const box = buildLabelObstacle(left, candidateTop, maxWidth, align, text);
    let overlapArea = 0;
    for (const obs of obstacles) {
      const ox = Math.max(0, Math.min(box.xEnd, obs.xEnd) - Math.max(box.xStart, obs.xStart));
      const oy = Math.max(0, Math.min(box.yEnd, obs.yEnd) - Math.max(box.yStart, obs.yStart));
      overlapArea += ox * oy;
    }
    if (overlapArea === 0) return candidateTop;
    if (overlapArea < bestOverlapArea) {
      bestOverlapArea = overlapArea;
      bestTop = candidateTop;
    }
  }
  return bestTop;
}

function computeReferenceLines(
  spec: ChartSpec,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  plotLeft: number,
  plotTop: number,
  innerWidth: number,
  innerHeight: number,
): { lines: ComputedReferenceLine[]; obstacles: LabelObstacle[] } {
  const rawLines = spec.referenceLines;
  if (!rawLines || rawLines.length === 0) return { lines: [], obstacles: [] };
  if (spec.type !== "line" && spec.type !== "scatter") return { lines: [], obstacles: [] };

  const plotRight = plotLeft + innerWidth;
  const plotBottom = plotTop + innerHeight;
  const maxWidth = Math.min(110, Math.min(innerWidth, Math.max(40, Math.floor(innerWidth * 0.45))));
  const obstacles: LabelObstacle[] = [];
  const results: ComputedReferenceLine[] = [];

  for (const [index, line] of rawLines.slice(0, MAX_REFERENCE_LINES).entries()) {
    if (!Number.isFinite(line.value)) continue;
    const tone: ReferenceLineTone = line.tone ?? "neutral";
    const style: ReferenceLineStyle = line.style ?? "dashed";

    if (line.axis === "x") {
      if (line.value < xMin || line.value > xMax) continue;
      const px = plotLeft + normalizeAxis(line.value, xMin, xMax) * innerWidth;
      const trimmed = line.label?.trim();
      let label: ComputedReferenceLineLabel | undefined;
      if (trimmed) {
        const placeRight = px + 4 + maxWidth <= plotRight;
        const align: "left" | "right" = placeRight ? "left" : "right";
        const rawLeft = placeRight ? px + 4 : px - 4 - maxWidth;
        const left = clampRect(rawLeft, plotLeft, plotRight - maxWidth);
        const top = findBestLabelTop(
          plotTop + 2,
          left,
          maxWidth,
          align,
          trimmed,
          plotTop,
          plotBottom,
          obstacles,
          true,
        );
        label = { text: trimmed, left, top, maxWidth, align };
        obstacles.push(buildLabelObstacle(left, top, maxWidth, align, trimmed));
      }
      results.push({
        index,
        axis: "x",
        value: line.value,
        tone,
        style,
        positionPx: px,
        x1: px,
        y1: plotTop,
        x2: px,
        y2: plotBottom,
        ...(label ? { label } : {}),
      });
    } else {
      if (line.value < yMin || line.value > yMax) continue;
      const py = plotTop + (1 - normalizeAxis(line.value, yMin, yMax)) * innerHeight;
      const trimmed = line.label?.trim();
      let label: ComputedReferenceLineLabel | undefined;
      if (trimmed) {
        const left = clampRect(plotRight - maxWidth - 2, plotLeft, plotRight - maxWidth);
        const rawTop = py - LABEL_HEIGHT - 2;
        const preferDown = rawTop < plotTop;
        const initialTop = preferDown ? py + 3 : rawTop;
        const top = findBestLabelTop(
          initialTop,
          left,
          maxWidth,
          "right",
          trimmed,
          plotTop,
          plotBottom,
          obstacles,
          preferDown,
        );
        label = { text: trimmed, left, top, maxWidth, align: "right" };
        obstacles.push(buildLabelObstacle(left, top, maxWidth, "right", trimmed));
      }
      results.push({
        index,
        axis: "y",
        value: line.value,
        tone,
        style,
        positionPx: py,
        x1: plotLeft,
        y1: py,
        x2: plotRight,
        y2: py,
        ...(label ? { label } : {}),
      });
    }
  }

  return { lines: results, obstacles };
}

function computeScatterAnnotations(
  spec: ChartSpec,
  series: ComputedSeries[],
  plotLeft: number,
  plotTop: number,
  innerWidth: number,
  innerHeight: number,
  initialObstacles: readonly LabelObstacle[],
): ComputedScatterAnnotation[] {
  if (spec.type !== "scatter" || !spec.series || spec.series.length === 0) return [];

  const plotRight = plotLeft + innerWidth;
  const plotBottom = plotTop + innerHeight;
  const midX = plotLeft + innerWidth / 2;
  const midY = plotTop + innerHeight / 2;
  const maxWidth = Math.min(84, Math.min(innerWidth, Math.max(36, Math.floor(innerWidth * 0.3))));
  const obstacles: LabelObstacle[] = [...initialObstacles];
  const annotations: ComputedScatterAnnotation[] = [];

  for (const [sIdx, rawSeries] of spec.series.entries()) {
    const computedSeries = series[sIdx];
    if (!computedSeries) continue;
    for (const [pIdx, rawPt] of rawSeries.data.entries()) {
      if (annotations.length >= MAX_SCATTER_ANNOTATIONS) return annotations;
      const text = rawPt.label?.trim();
      if (!text) continue;
      const pt = computedSeries.points[pIdx];
      if (!pt) continue;

      const onRight = pt.px > midX;
      const onTop = pt.py < midY;
      const align: "left" | "right" = onRight ? "right" : "left";
      const rawLeft = onRight ? pt.px - 6 - maxWidth : pt.px + 6;
      const left = clampRect(rawLeft, plotLeft, plotRight - maxWidth);
      const initialTop = onTop ? pt.py + 4 : pt.py - LABEL_HEIGHT - 2;
      const top = findBestLabelTop(
        initialTop,
        left,
        maxWidth,
        align,
        text,
        plotTop,
        plotBottom,
        obstacles,
        onTop,
      );
      obstacles.push(buildLabelObstacle(left, top, maxWidth, align, text));
      annotations.push({
        seriesIndex: sIdx,
        pointIndex: pIdx,
        text,
        left,
        top,
        maxWidth,
        align,
      });
    }
  }

  return annotations;
}

function thinXTicks(
  ticks: number[],
  xMin: number,
  xMax: number,
  innerWidth: number,
  minSpacingPx = 38,
): number[] {
  if (ticks.length <= 2) return ticks;
  const kept: number[] = [];
  let lastPx = -Infinity;
  for (let i = 0; i < ticks.length; i += 1) {
    const tick = ticks[i];
    if (tick === undefined) continue;
    const px = normalizeAxis(tick, xMin, xMax) * innerWidth;
    const isLast = i === ticks.length - 1;
    if (isLast && kept.length > 0 && px - lastPx < minSpacingPx) {
      if (kept.length > 1) kept.pop();
      kept.push(tick);
      lastPx = px;
    } else if (px - lastPx >= minSpacingPx) {
      kept.push(tick);
      lastPx = px;
    }
  }
  return kept;
}

const DEFAULT_PLOT_PADDING: PlotPadding = {
  top: 16,
  right: 56,
  bottom: 26,
  left: 48,
};

export function computeMultiSeriesPlot(
  spec: ChartSpec,
  width: number,
  height: number,
  paddingOverride?: PlotPadding,
): MultiSeriesPlot {
  const defaultPadding = paddingOverride ?? DEFAULT_PLOT_PADDING;
  const normalizedSeries =
    spec.series && spec.series.length > 0
      ? spec.series
      : [
          {
            name: spec.yLabel ?? spec.title,
            color: "accent" as const,
            band: spec.band,
            data: (spec.data ?? []).map((datum) => ({
              label: datum.label,
              value: datum.value,
              x: datum.x,
              y: datum.y,
              ...(datum.error !== undefined ? { error: datum.error } : {}),
              ...(datum.ciLow !== undefined ? { ciLow: datum.ciLow } : {}),
              ...(datum.ciHigh !== undefined ? { ciHigh: datum.ciHigh } : {}),
            })),
          },
        ];

  const allX: number[] = [];
  const allY: number[] = [];

  for (const s of normalizedSeries) {
    for (const [idx, pt] of s.data.entries()) {
      allX.push(pt.x ?? idx);
      allY.push(pt.value);
      const u = resolveUncertaintyBounds(pt.value, pt.error, pt.ciLow, pt.ciHigh);
      if (u) {
        allY.push(u.low, u.high);
      }
    }
  }

  if (allX.length === 0 || allY.length === 0) {
    return {
      xTicks: [0, 1],
      yTicks: [0, 1],
      xMin: 0,
      xMax: 1,
      yMin: 0,
      yMax: 1,
      padding: defaultPadding,
      series: [],
      referenceLines: [],
      annotations: [],
    };
  }

  const rawXMin = Math.min(...allX);
  const rawXMax = Math.max(...allX);
  const rawYMin = Math.min(...allY);
  const rawYMax = Math.max(...allY);

  const yAxisLow = rawYMin >= 0 && rawYMax > 0 && rawYMin <= rawYMax * 0.35 ? 0 : rawYMin;
  const yTicks = computeNiceTicks(yAxisLow, rawYMax, 6);
  const yMin = yTicks[0] ?? rawYMin;
  const yMax = yTicks[yTicks.length - 1] ?? rawYMax;

  const uniqueSortedX = [...new Set(allX)].sort((a, b) => a - b);
  const useRawXTicks = uniqueSortedX.length >= 2 && uniqueSortedX.length <= 6;
  const rawXTicks = useRawXTicks ? uniqueSortedX : computeNiceTicks(rawXMin, rawXMax, 5);
  const xMin = useRawXTicks ? rawXMin : (rawXTicks[0] ?? rawXMin);
  const xMax = useRawXTicks ? rawXMax : (rawXTicks[rawXTicks.length - 1] ?? rawXMax);

  const hasActiveRefLines = (spec.referenceLines ?? [])
    .slice(0, MAX_REFERENCE_LINES)
    .some((line) => {
      if (!Number.isFinite(line.value)) return false;
      return line.axis === "x"
        ? line.value >= xMin && line.value <= xMax
        : line.value >= yMin && line.value <= yMax;
    });
  const hasScatterOverlay =
    spec.type === "scatter" &&
    (hasActiveRefLines ||
      Boolean(spec.series?.some((s) => s.data.some((pt) => Boolean(pt.label?.trim())))));

  const maxEndLabelLen = normalizedSeries.reduce((acc, s) => {
    const last = s.data[s.data.length - 1];
    if (!last) return acc;
    const len = formatNumber(last.value, spec.unit).length;
    return Math.max(acc, len);
  }, 0);

  const padding: PlotPadding = paddingOverride ?? {
    ...DEFAULT_PLOT_PADDING,
    right: hasScatterOverlay ? 16 : Math.min(92, Math.max(52, maxEndLabelLen * 7 + 16)),
  };

  const innerWidth = Math.max(1, width - padding.left - padding.right);
  const innerHeight = Math.max(1, height - padding.top - padding.bottom);
  const xTicks = thinXTicks(rawXTicks, xMin, xMax, innerWidth);

  const slots = assignStableSeriesPaletteSlots(normalizedSeries.map((s) => s.name));
  const isSingleSeries = normalizedSeries.length === 1;
  const series: ComputedSeries[] = normalizedSeries.map((s, sIdx) => {
    const explicitColor = isSingleSeries ? (s.color ?? ("accent" as const)) : s.color;
    const paletteSlot = slots[sIdx] ?? (sIdx % 6);
    const color =
      explicitColor ?? DEFAULT_SERIES_COLORS[sIdx % DEFAULT_SERIES_COLORS.length] ?? "accent";
    const useBand = spec.type === "line" && (s.band ?? spec.band ?? true);
    const points: MultiSeriesPoint[] = s.data.map((pt, pIdx) => {
      const xValue = pt.x ?? pIdx;
      const yValue = pt.value;
      const xNorm = normalizeAxis(xValue, xMin, xMax);
      const yNorm = normalizeAxis(yValue, yMin, yMax);
      const uncertainty = resolveUncertaintyBounds(pt.value, pt.error, pt.ciLow, pt.ciHigh);
      const lowPy = uncertainty
        ? padding.top + (1 - normalizeAxis(uncertainty.low, yMin, yMax)) * innerHeight
        : undefined;
      const highPy = uncertainty
        ? padding.top + (1 - normalizeAxis(uncertainty.high, yMin, yMax)) * innerHeight
        : undefined;
      return {
        index: pIdx,
        label: pt.label ?? formatNumber(xValue),
        xValue,
        yValue,
        px: padding.left + xNorm * innerWidth,
        py: padding.top + (1 - yNorm) * innerHeight,
        ...(uncertainty !== undefined ? { uncertainty, lowPy, highPy } : {}),
      };
    });

    const { slices: bandSlices, coveredIndices } = useBand
      ? computeConfidenceBandSlices(points)
      : { slices: [], coveredIndices: new Set<number>() };

    for (const pt of points) {
      if (pt.uncertainty !== undefined) {
        pt.showWhisker = !coveredIndices.has(pt.index);
      }
    }

    const segments: LineSegment[] = [];
    if (spec.type === "line" && points.length >= 2) {
      for (let i = 0; i < points.length - 1; i += 1) {
        const start = points[i];
        const end = points[i + 1];
        if (!start || !end) continue;
        const dx = end.px - start.px;
        const dy = end.py - start.py;
        segments.push({
          x1: start.px,
          y1: start.py,
          x2: end.px,
          y2: end.py,
          length: Math.hypot(dx, dy),
          angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
        });
      }
    }

    const endPoint = points[points.length - 1];
    const endLabel = endPoint ? formatNumber(endPoint.yValue, spec.unit) : "";

    return {
      name: s.name,
      color,
      ...(explicitColor !== undefined ? { explicitColor } : {}),
      paletteSlot,
      points,
      segments,
      bandSlices,
      endPoint,
      endLabel,
      endLabelY: endPoint ? endPoint.py : padding.top,
    };
  });

  // Vertically separate colliding end labels so converging series stay readable.
  const labelOrder = series
    .map((s, idx) => ({ idx, y: s.endLabelY }))
    .filter((item) => series[item.idx]?.endPoint !== undefined)
    .sort((a, b) => a.y - b.y);
  const minGap = 14;
  for (let i = 1; i < labelOrder.length; i += 1) {
    const prev = labelOrder[i - 1];
    const curr = labelOrder[i];
    if (!prev || !curr) continue;
    if (curr.y - prev.y < minGap) {
      curr.y = Math.min(height - padding.bottom, prev.y + minGap);
    }
  }
  for (const item of labelOrder) {
    const target = series[item.idx];
    if (target) target.endLabelY = item.y;
  }

  const { lines: referenceLines, obstacles: refObstacles } = computeReferenceLines(
    spec,
    xMin,
    xMax,
    yMin,
    yMax,
    padding.left,
    padding.top,
    innerWidth,
    innerHeight,
  );
  const annotations = computeScatterAnnotations(
    spec,
    series,
    padding.left,
    padding.top,
    innerWidth,
    innerHeight,
    refObstacles,
  );

  return {
    xTicks,
    yTicks,
    xMin,
    xMax,
    yMin,
    yMax,
    padding,
    series,
    referenceLines,
    annotations,
  };
}

export interface HeatmapCell {
  rowIndex: number;
  colIndex: number;
  rowLabel: string;
  colLabel: string;
  value: number;
  intensity: number;
  isNegative: boolean;
}

export interface HeatmapLayout {
  rows: string[];
  cols: string[];
  min: number;
  max: number;
  isDiverging: boolean;
  cells: HeatmapCell[][];
}

export function computeHeatmapLayout(spec: ChartSpec): HeatmapLayout {
  const matrix = spec.matrix;
  if (!matrix || matrix.rows.length === 0 || matrix.cols.length === 0) {
    return { rows: [], cols: [], min: 0, max: 0, isDiverging: false, cells: [] };
  }

  const allValues: number[] = [];
  for (const row of matrix.values) {
    for (const v of row) {
      if (Number.isFinite(v)) {
        allValues.push(v);
      }
    }
  }

  if (allValues.length === 0) {
    return { rows: matrix.rows, cols: matrix.cols, min: 0, max: 0, isDiverging: false, cells: [] };
  }

  const min = Math.min(...allValues);
  const max = Math.max(...allValues);
  const isDiverging = min < 0 && max > 0;
  const absMax = Math.max(...allValues.map((v) => Math.abs(v)), 0);
  const span = max - min;

  const cells: HeatmapCell[][] = matrix.rows.map((rowLabel, rIdx) => {
    const rawRow = matrix.values[rIdx] ?? [];
    return matrix.cols.map((colLabel, cIdx) => {
      const rawValue = rawRow[cIdx] ?? 0;
      const value = Number.isFinite(rawValue) ? rawValue : 0;
      let intensity = 0;
      if (isDiverging) {
        intensity = absMax === 0 ? 0 : Math.min(1, Math.abs(value) / absMax);
      } else if (span > 0 && Number.isFinite(span)) {
        intensity = Math.min(1, Math.max(0, (value - min) / span));
      } else {
        intensity = absMax === 0 ? 0 : 0.6;
      }
      return {
        rowIndex: rIdx,
        colIndex: cIdx,
        rowLabel,
        colLabel,
        value,
        intensity,
        isNegative: value < 0,
      };
    });
  });

  return {
    rows: matrix.rows,
    cols: matrix.cols,
    min,
    max,
    isDiverging,
    cells,
  };
}
