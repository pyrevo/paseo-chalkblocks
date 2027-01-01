import { z } from "zod";

export const CHART_LANGUAGES = ["chalk-chart", "openghost-chart", "og-chart"] as const;
export const MAX_REFERENCE_LINES = 6;
export const MAX_SCATTER_ANNOTATIONS = 12;

const FiniteNumberSchema = z.number().finite();

export const DeltaToneSchema = z.enum(["positive", "negative", "neutral"]);
export const SeriesColorSchema = z.enum(["accent", "warning", "success", "danger", "muted"]);
export const ReferenceLineAxisSchema = z.enum(["x", "y"]);
export const ReferenceLineToneSchema = z.enum([
  "accent",
  "success",
  "warning",
  "danger",
  "neutral",
]);
export const ReferenceLineStyleSchema = z.enum(["solid", "dashed"]);

export const ReferenceLineSchema = z.object({
  axis: ReferenceLineAxisSchema,
  value: FiniteNumberSchema,
  label: z.string().trim().min(1).max(60).optional(),
  tone: ReferenceLineToneSchema.optional(),
  style: ReferenceLineStyleSchema.optional(),
});

export const ChartDatumSchema = z
  .object({
    label: z.string().min(1).max(120),
    value: FiniteNumberSchema.optional(),
    x: FiniteNumberSchema.optional(),
    y: FiniteNumberSchema.optional(),
    group: z.string().min(1).max(60).optional(),
    delta: z.string().min(1).max(40).optional(),
    deltaTone: DeltaToneSchema.optional(),
    unit: z.string().max(24).optional(),
  })
  .superRefine((datum, ctx) => {
    if (datum.value === undefined && datum.y === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["value"],
        message: 'Chart datum requires a finite numeric "value" or "y".',
      });
    }
  })
  .transform((datum) => ({
    ...datum,
    value: datum.value ?? (datum.y as number),
  }));

export const SeriesPointSchema = z
  .object({
    label: z.string().min(1).max(120).optional(),
    value: FiniteNumberSchema.optional(),
    x: FiniteNumberSchema.optional(),
    y: FiniteNumberSchema.optional(),
  })
  .superRefine((pt, ctx) => {
    if (pt.value === undefined && pt.y === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["value"],
        message: 'Series point requires a finite numeric "value" or "y".',
      });
    }
  })
  .transform((pt) => ({
    ...pt,
    value: pt.value ?? (pt.y as number),
  }));

export const ChartSeriesSchema = z.object({
  name: z.string().min(1).max(60),
  color: SeriesColorSchema.optional(),
  data: z.array(SeriesPointSchema).min(1).max(100),
});

export const HeatmapMatrixSchema = z
  .object({
    rows: z.array(z.string().trim().min(1).max(40)).min(1).max(16),
    cols: z.array(z.string().trim().min(1).max(40)).min(1).max(16),
    values: z.array(z.array(FiniteNumberSchema).min(1).max(16)).min(1).max(16),
  })
  .superRefine((matrix, ctx) => {
    if (matrix.values.length !== matrix.rows.length) {
      ctx.addIssue({
        code: "custom",
        path: ["values"],
        message: `Matrix row count (${matrix.values.length}) must match rows length (${matrix.rows.length}).`,
      });
      return;
    }
    for (const [rIdx, row] of matrix.values.entries()) {
      if (row.length !== matrix.cols.length) {
        ctx.addIssue({
          code: "custom",
          path: ["values", rIdx],
          message: `Matrix row ${rIdx} length (${row.length}) must match cols length (${matrix.cols.length}).`,
        });
      }
    }
  });

export const ChartSpecSchema = z
  .object({
    title: z.string().min(1).max(160),
    subtitle: z.string().max(240).optional(),
    type: z.enum(["bar", "line", "scatter", "metric", "histogram", "heatmap"]),
    xLabel: z.string().max(80).optional(),
    yLabel: z.string().max(80).optional(),
    unit: z.string().max(24).optional(),
    caption: z.string().max(400).optional(),
    data: z.array(ChartDatumSchema).min(1).max(100).optional(),
    series: z.array(ChartSeriesSchema).min(1).max(6).optional(),
    matrix: HeatmapMatrixSchema.optional(),
    referenceLines: z.array(ReferenceLineSchema).max(MAX_REFERENCE_LINES).optional(),
  })
  .superRefine((spec, ctx) => {
    const hasData = Array.isArray(spec.data) && spec.data.length > 0;
    const hasSeries = Array.isArray(spec.series) && spec.series.length > 0;
    const hasMatrix = spec.matrix !== undefined;
    const hasRefLines = spec.referenceLines !== undefined;

    if (hasRefLines && spec.type !== "line" && spec.type !== "scatter") {
      ctx.addIssue({
        code: "custom",
        path: ["referenceLines"],
        message: `Chart type "${spec.type}" does not support "referenceLines"; supported on "line" and "scatter".`,
      });
      return;
    }

    if (spec.type === "heatmap") {
      if (!hasMatrix) {
        ctx.addIssue({
          code: "custom",
          path: ["matrix"],
          message: 'Chart type "heatmap" requires a "matrix" object.',
        });
      }
      if (hasData || hasSeries) {
        ctx.addIssue({
          code: "custom",
          path: [hasData ? "data" : "series"],
          message: 'Chart type "heatmap" only accepts "matrix" (not "data" or "series").',
        });
      }
      return;
    }

    if (hasMatrix) {
      ctx.addIssue({
        code: "custom",
        path: ["matrix"],
        message: `Chart type "${spec.type}" does not support "matrix".`,
      });
      return;
    }

    if ((spec.type === "bar" || spec.type === "metric" || spec.type === "histogram") && !hasData) {
      ctx.addIssue({
        code: "custom",
        path: ["data"],
        message: `Chart type "${spec.type}" requires a non-empty "data" array.`,
      });
      return;
    }
    if ((spec.type === "bar" || spec.type === "metric" || spec.type === "histogram") && hasSeries) {
      ctx.addIssue({
        code: "custom",
        path: ["series"],
        message: `Chart type "${spec.type}" does not support "series"; use "data".`,
      });
      return;
    }
    if (hasData && hasSeries) {
      ctx.addIssue({
        code: "custom",
        path: ["series"],
        message: 'Provide either "data" or "series", not both.',
      });
      return;
    }
    if (!hasData && !hasSeries) {
      ctx.addIssue({
        code: "custom",
        path: ["data"],
        message: 'Chart spec requires either "data" or "series".',
      });
      return;
    }
    if (spec.series) {
      const seen = new Set<string>();
      for (const [index, s] of spec.series.entries()) {
        if (seen.has(s.name)) {
          ctx.addIssue({
            code: "custom",
            path: ["series", index, "name"],
            message: `Duplicate series name "${s.name}".`,
          });
        }
        seen.add(s.name);
      }
    }
  });

export type DeltaTone = z.infer<typeof DeltaToneSchema>;
export type SeriesColor = z.infer<typeof SeriesColorSchema>;
export type ReferenceLineAxis = z.infer<typeof ReferenceLineAxisSchema>;
export type ReferenceLineTone = z.infer<typeof ReferenceLineToneSchema>;
export type ReferenceLineStyle = z.infer<typeof ReferenceLineStyleSchema>;
export type ReferenceLine = z.infer<typeof ReferenceLineSchema>;
export type ChartDatum = z.infer<typeof ChartDatumSchema>;
export type SeriesPoint = z.infer<typeof SeriesPointSchema>;
export type ChartSeries = z.infer<typeof ChartSeriesSchema>;
export type HeatmapMatrix = z.infer<typeof HeatmapMatrixSchema>;
export type ChartSpec = z.infer<typeof ChartSpecSchema>;
