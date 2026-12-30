import {
  ChartSpecSchema,
  type ChartDatum,
  type ChartSpec,
  type DeltaTone,
  type SeriesColor,
} from "../../shared/chart.ts";
import { parseJsonBlock, type ParseResult } from "./parse.ts";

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
}

export interface BarLayout {
  min: number;
  max: number;
  total: number;
  bars: ComputedBar[];
}

export function computeBarLayout(spec: ChartSpec): BarLayout {
  const data = spec.data ?? [];
  if (data.length === 0) {
    return { min: 0, max: 0, total: 0, bars: [] };
  }

  const values = data.map((datum) => datum.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const absValues = values.map((v) => Math.abs(v));
  const absMax = Math.max(...absValues, 0);
  const total = values.reduce((acc, v) => acc + v, 0);
  const scaledAbsSum =
    absMax === 0 ? 0 : absValues.reduce((acc, v) => acc + v / absMax, 0);

  const bars: ComputedBar[] = data.map((datum, index) => {
    const ratio = absMax === 0 ? 0 : Math.abs(datum.value) / absMax;
    const sharePercent =
      absMax === 0 || scaledAbsSum === 0 ? 0 : Math.round((ratio / scaledAbsSum) * 100);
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
    };
  });

  return { min, max, total, bars };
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
    yValue: datum.y ?? datum.value,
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
}

export interface ComputedSeries {
  name: string;
  color: SeriesColor;
  points: MultiSeriesPoint[];
  segments: LineSegment[];
  endPoint: MultiSeriesPoint | undefined;
  endLabel: string;
  endLabelY: number;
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
}

const DEFAULT_SERIES_COLORS: readonly SeriesColor[] = [
  "accent",
  "warning",
  "success",
  "danger",
  "muted",
];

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
            data: (spec.data ?? []).map((datum) => ({
              label: datum.label,
              value: datum.value,
              x: datum.x,
              y: datum.y,
            })),
          },
        ];

  const allX: number[] = [];
  const allY: number[] = [];

  for (const s of normalizedSeries) {
    for (const [idx, pt] of s.data.entries()) {
      allX.push(pt.x ?? idx);
      allY.push(pt.y ?? pt.value);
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
    };
  }

  const maxEndLabelLen = normalizedSeries.reduce((acc, s) => {
    const last = s.data[s.data.length - 1];
    if (!last) return acc;
    const len = formatNumber(last.y ?? last.value, spec.unit).length;
    return Math.max(acc, len);
  }, 0);

  const padding: PlotPadding = paddingOverride ?? {
    ...DEFAULT_PLOT_PADDING,
    right: Math.min(92, Math.max(52, maxEndLabelLen * 7 + 16)),
  };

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

  const innerWidth = Math.max(1, width - padding.left - padding.right);
  const innerHeight = Math.max(1, height - padding.top - padding.bottom);
  const xTicks = thinXTicks(rawXTicks, xMin, xMax, innerWidth);

  const series: ComputedSeries[] = normalizedSeries.map((s, sIdx) => {
    const color =
      s.color ?? DEFAULT_SERIES_COLORS[sIdx % DEFAULT_SERIES_COLORS.length] ?? "accent";
    const points: MultiSeriesPoint[] = s.data.map((pt, pIdx) => {
      const xValue = pt.x ?? pIdx;
      const yValue = pt.y ?? pt.value;
      const xNorm = normalizeAxis(xValue, xMin, xMax);
      const yNorm = normalizeAxis(yValue, yMin, yMax);
      return {
        index: pIdx,
        label: pt.label ?? formatNumber(xValue),
        xValue,
        yValue,
        px: padding.left + xNorm * innerWidth,
        py: padding.top + (1 - yNorm) * innerHeight,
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

    const endPoint = points[points.length - 1];
    const endLabel = endPoint ? formatNumber(endPoint.yValue, spec.unit) : "";

    return {
      name: s.name,
      color,
      points,
      segments,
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

  return {
    xTicks,
    yTicks,
    xMin,
    xMax,
    yMin,
    yMax,
    padding,
    series,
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
