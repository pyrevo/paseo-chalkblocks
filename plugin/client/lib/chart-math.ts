import {
  ChartSpecSchema,
  type ChartDatum,
  type ChartSpec,
  type DeltaTone,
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
  unit?: string;
}

export interface BarLayout {
  min: number;
  max: number;
  total: number;
  bars: ComputedBar[];
}

export function computeBarLayout(spec: ChartSpec): BarLayout {
  if (spec.data.length === 0) {
    return { min: 0, max: 0, total: 0, bars: [] };
  }

  const values = spec.data.map((datum) => datum.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const absValues = values.map((v) => Math.abs(v));
  const absMax = Math.max(...absValues, 0);
  const total = values.reduce((acc, v) => acc + v, 0);
  // Scale by absMax before summing so large finite values (e.g., 1e308) do not overflow to Infinity.
  const scaledAbsSum =
    absMax === 0 ? 0 : absValues.reduce((acc, v) => acc + v / absMax, 0);

  const bars: ComputedBar[] = spec.data.map((datum, index) => {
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

function normalizeAxis(value: number, min: number, max: number): number {
  const span = max - min;
  if (span === 0) return 0.5;
  if (Number.isFinite(span)) {
    return (value - min) / span;
  }
  // Overflow-safe normalization when min and max span > Number.MAX_VALUE (e.g. -1e308..1e308).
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
  if (spec.data.length === 0) {
    return { xMin: 0, xMax: 0, yMin: 0, yMax: 0, points: [], segments: [] };
  }

  const rawPoints = spec.data.map((datum, index) => ({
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
