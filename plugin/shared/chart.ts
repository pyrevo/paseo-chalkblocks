import { z } from "zod";

export const CHART_LANGUAGES = ["openghost-chart", "og-chart"] as const;

const FiniteNumberSchema = z.number().finite();

export const DeltaToneSchema = z.enum(["positive", "negative", "neutral"]);
export const SeriesColorSchema = z.enum(["accent", "warning", "success", "danger", "muted"]);

export const ChartDatumSchema = z.object({
  label: z.string().min(1).max(120),
  value: FiniteNumberSchema,
  x: FiniteNumberSchema.optional(),
  y: FiniteNumberSchema.optional(),
  group: z.string().min(1).max(60).optional(),
  delta: z.string().min(1).max(40).optional(),
  deltaTone: DeltaToneSchema.optional(),
  unit: z.string().max(24).optional(),
});

export const SeriesPointSchema = z.object({
  label: z.string().min(1).max(120).optional(),
  value: FiniteNumberSchema,
  x: FiniteNumberSchema.optional(),
  y: FiniteNumberSchema.optional(),
});

export const ChartSeriesSchema = z.object({
  name: z.string().min(1).max(60),
  color: SeriesColorSchema.optional(),
  data: z.array(SeriesPointSchema).min(1).max(100),
});

export const ChartSpecSchema = z
  .object({
    title: z.string().min(1).max(160),
    subtitle: z.string().max(240).optional(),
    type: z.enum(["bar", "line", "scatter", "metric"]),
    xLabel: z.string().max(80).optional(),
    yLabel: z.string().max(80).optional(),
    unit: z.string().max(24).optional(),
    caption: z.string().max(400).optional(),
    data: z.array(ChartDatumSchema).min(1).max(100).optional(),
    series: z.array(ChartSeriesSchema).min(1).max(6).optional(),
  })
  .superRefine((spec, ctx) => {
    const hasData = Array.isArray(spec.data) && spec.data.length > 0;
    const hasSeries = Array.isArray(spec.series) && spec.series.length > 0;
    if ((spec.type === "bar" || spec.type === "metric") && !hasData) {
      ctx.addIssue({
        code: "custom",
        path: ["data"],
        message: `Chart type "${spec.type}" requires a non-empty "data" array.`,
      });
      return;
    }
    if ((spec.type === "bar" || spec.type === "metric") && hasSeries) {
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
export type ChartDatum = z.infer<typeof ChartDatumSchema>;
export type SeriesPoint = z.infer<typeof SeriesPointSchema>;
export type ChartSeries = z.infer<typeof ChartSeriesSchema>;
export type ChartSpec = z.infer<typeof ChartSpecSchema>;
