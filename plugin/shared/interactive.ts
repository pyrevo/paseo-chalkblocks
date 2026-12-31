import { z } from "zod";
import { SeriesColorSchema } from "./chart.ts";

export const INTERACTIVE_LANGUAGES = ["chalk-interactive", "openghost-interactive", "og-sim"] as const;

export const RESERVED_EXPR_NAMES = new Set([
  "pi",
  "e",
  "abs",
  "sqrt",
  "log",
  "log10",
  "exp",
  "sin",
  "cos",
  "tan",
  "floor",
  "ceil",
  "round",
  "sign",
  "min",
  "max",
  "pow",
  "clamp",
  "__proto__",
  "constructor",
  "prototype",
]);

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const PARAM_NAME_RE = /^[a-zA-Z_][a-zA-Z0-9_]{0,31}$/;
const FiniteNumberSchema = z.number().finite();

export const InteractiveParamSchema = z
  .object({
    name: z.string().regex(PARAM_NAME_RE, "Parameter name must be a valid identifier (1-32 chars)."),
    label: z.string().min(1).max(100),
    min: FiniteNumberSchema,
    max: FiniteNumberSchema,
    default: FiniteNumberSchema,
    step: FiniteNumberSchema.positive().optional(),
    unit: z.string().max(24).optional(),
  })
  .superRefine((param, ctx) => {
    if (RESERVED_EXPR_NAMES.has(param.name)) {
      ctx.addIssue({
        code: "custom",
        path: ["name"],
        message: `Parameter name "${param.name}" is reserved.`,
      });
    }
    if (param.max <= param.min) {
      ctx.addIssue({
        code: "custom",
        path: ["max"],
        message: 'Parameter "max" must be greater than "min".',
      });
      return;
    }
    if (!Number.isFinite(param.max - param.min)) {
      ctx.addIssue({
        code: "custom",
        path: ["max"],
        message: "Parameter range (max - min) must be finite.",
      });
      return;
    }
    if (param.default < param.min || param.default > param.max) {
      ctx.addIssue({
        code: "custom",
        path: ["default"],
        message: 'Parameter "default" must lie within [min, max].',
      });
    }
  });

export const InteractiveBarSchema = z.object({
  label: z.string().min(1).max(80),
  value: z.union([FiniteNumberSchema, z.string().min(1).max(240)]),
  max: FiniteNumberSchema.positive().optional(),
  unit: z.string().max(24).optional(),
  precision: z.number().int().min(0).max(6).optional(),
  color: SeriesColorSchema.optional(),
});

export const ThresholdToneSchema = z.enum([
  "accent",
  "success",
  "warning",
  "danger",
  "neutral",
]);

export const InteractiveThresholdSchema = z
  .object({
    min: FiniteNumberSchema.optional(),
    max: FiniteNumberSchema.optional(),
    label: z.string().min(1).max(40),
    tone: ThresholdToneSchema.optional(),
  })
  .superRefine((rule, ctx) => {
    if (rule.min === undefined && rule.max === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["min"],
        message: 'Threshold must specify at least one of "min" or "max".',
      });
      return;
    }
    if (rule.min !== undefined && rule.max !== undefined && rule.max < rule.min) {
      ctx.addIssue({
        code: "custom",
        path: ["max"],
        message: 'Threshold "max" must be greater than or equal to "min".',
      });
    }
  });

export const InteractiveCurveSchema = z.object({
  name: z.string().min(1).max(60),
  expression: z.string().min(1).max(240),
  color: SeriesColorSchema.optional(),
});

export const InteractivePlotSchema = z
  .object({
    xVar: z.string().regex(PARAM_NAME_RE, "xVar must be a valid identifier (1-32 chars).").optional(),
    xMin: FiniteNumberSchema,
    xMax: FiniteNumberSchema,
    steps: z.number().int().min(4).max(60).optional(),
    xLabel: z.string().max(60).optional(),
    yLabel: z.string().max(60).optional(),
    yMin: FiniteNumberSchema.optional(),
    yMax: FiniteNumberSchema.optional(),
    unit: z.string().max(24).optional(),
    markerX: z.union([FiniteNumberSchema, z.string().min(1).max(240)]).optional(),
    curves: z.array(InteractiveCurveSchema).min(1).max(3),
  })
  .superRefine((plot, ctx) => {
    const xVar = plot.xVar ?? "x";
    if (RESERVED_EXPR_NAMES.has(xVar)) {
      ctx.addIssue({
        code: "custom",
        path: ["xVar"],
        message: `Plot xVar "${xVar}" is reserved.`,
      });
    }
    if (plot.xMax <= plot.xMin) {
      ctx.addIssue({
        code: "custom",
        path: ["xMax"],
        message: 'Plot "xMax" must be greater than "xMin".',
      });
    } else if (!Number.isFinite(plot.xMax - plot.xMin)) {
      ctx.addIssue({
        code: "custom",
        path: ["xMax"],
        message: "Plot x range (xMax - xMin) must be finite.",
      });
    }
    if (plot.yMin !== undefined && plot.yMax !== undefined) {
      if (plot.yMax <= plot.yMin) {
        ctx.addIssue({
          code: "custom",
          path: ["yMax"],
          message: 'Plot "yMax" must be greater than "yMin".',
        });
      } else if (!Number.isFinite(plot.yMax - plot.yMin)) {
        ctx.addIssue({
          code: "custom",
          path: ["yMax"],
          message: "Plot y range (yMax - yMin) must be finite.",
        });
      }
    }
    const curveNames = new Set<string>();
    for (const [idx, curve] of plot.curves.entries()) {
      if (curveNames.has(curve.name)) {
        ctx.addIssue({
          code: "custom",
          path: ["curves", idx, "name"],
          message: `Duplicate curve name "${curve.name}".`,
        });
      } else {
        curveNames.add(curve.name);
      }
    }
  });

export const InteractiveOutputSchema = z.object({
  label: z.string().min(1).max(100),
  expression: z.string().min(1).max(240),
  formula: z.string().min(1).max(320).optional(),
  unit: z.string().max(24).optional(),
  precision: z.number().int().min(0).max(6).optional(),
  color: SeriesColorSchema.optional(),
  thresholds: z.array(InteractiveThresholdSchema).max(6).optional(),
});

export const InteractivePresetSchema = z.object({
  label: z.string().min(1).max(60),
  values: z
    .record(z.string(), FiniteNumberSchema)
    .refine((v) => Object.keys(v).length > 0, "Preset must set at least one parameter."),
});

export const InteractiveSpecSchema = z
  .object({
    title: z.string().min(1).max(160),
    subtitle: z.string().max(240).optional(),
    params: z.array(InteractiveParamSchema).min(1).max(8),
    plot: InteractivePlotSchema.optional(),
    bars: z.array(InteractiveBarSchema).max(12).optional(),
    outputs: z.array(InteractiveOutputSchema).min(1).max(8),
    presets: z.array(InteractivePresetSchema).max(8).optional(),
    caption: z.string().max(400).optional(),
  })
  .superRefine((spec, ctx) => {
    const paramMap = new Map<string, { min: number; max: number }>();
    for (const [idx, param] of spec.params.entries()) {
      if (paramMap.has(param.name)) {
        ctx.addIssue({
          code: "custom",
          path: ["params", idx, "name"],
          message: `Duplicate parameter name "${param.name}".`,
        });
      } else {
        paramMap.set(param.name, { min: param.min, max: param.max });
      }
    }

    if (spec.plot) {
      const xVar = spec.plot.xVar ?? "x";
      if (paramMap.has(xVar)) {
        ctx.addIssue({
          code: "custom",
          path: ["plot", "xVar"],
          message: `Plot xVar "${xVar}" collides with parameter name "${xVar}".`,
        });
      }
    }

    if (spec.presets) {
      for (const [pIdx, preset] of spec.presets.entries()) {
        for (const key of Object.keys(preset.values)) {
          if (FORBIDDEN_KEYS.has(key)) {
            ctx.addIssue({
              code: "custom",
              path: ["presets", pIdx, "values", key],
              message: `Forbidden key "${key}" in preset values.`,
            });
            continue;
          }
          const bounds = paramMap.get(key);
          if (!bounds) {
            ctx.addIssue({
              code: "custom",
              path: ["presets", pIdx, "values", key],
              message: `Preset references unknown parameter "${key}".`,
            });
            continue;
          }
          const v = preset.values[key];
          if (v === undefined || v < bounds.min || v > bounds.max) {
            ctx.addIssue({
              code: "custom",
              path: ["presets", pIdx, "values", key],
              message: `Preset value for "${key}" must lie within [${bounds.min}, ${bounds.max}].`,
            });
          }
        }
      }
    }
  });

export type ThresholdTone = z.infer<typeof ThresholdToneSchema>;
export type InteractiveThreshold = z.infer<typeof InteractiveThresholdSchema>;
export type InteractiveCurve = z.infer<typeof InteractiveCurveSchema>;
export type InteractivePlot = z.infer<typeof InteractivePlotSchema>;
export type InteractiveParam = z.infer<typeof InteractiveParamSchema>;
export type InteractiveBar = z.infer<typeof InteractiveBarSchema>;
export type InteractiveOutput = z.infer<typeof InteractiveOutputSchema>;
export type InteractivePreset = z.infer<typeof InteractivePresetSchema>;
export type InteractiveSpec = z.infer<typeof InteractiveSpecSchema>;
