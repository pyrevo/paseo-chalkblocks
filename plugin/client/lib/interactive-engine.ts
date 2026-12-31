import {
  InteractiveSpecSchema,
  type InteractiveParam,
  type InteractiveSpec,
} from "../../shared/interactive.ts";
import type { SeriesColor } from "../../shared/chart.ts";
import { formatNumber } from "./chart-math.ts";
import {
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

export interface ComputedInteractiveOutput {
  label: string;
  value: number | null;
  formattedValue: string;
  formattedFormula?: string;
  color: SeriesColor;
}

export interface ComputedInteractiveState {
  bars: ComputedInteractiveBar[];
  outputs: ComputedInteractiveOutput[];
}

export function computeInteractiveState(
  spec: InteractiveSpec,
  values: Readonly<Record<string, number>>,
): ComputedInteractiveState {
  const scope: Record<string, number> = {};
  for (const param of spec.params) {
    const current = Object.hasOwn(values, param.name) ? values[param.name] : undefined;
    scope[param.name] =
      current !== undefined && Number.isFinite(current) ? current : param.default;
  }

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
    return {
      label: output.label,
      value,
      formattedValue: formatInteractiveValue(value, output.unit, output.precision),
      ...(formattedFormula !== undefined ? { formattedFormula } : {}),
      color: output.color ?? "accent",
    };
  });

  return { bars, outputs };
}
