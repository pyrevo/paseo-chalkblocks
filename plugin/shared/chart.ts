import { z } from "zod";

export const CHART_LANGUAGES = ["openghost-chart", "og-chart"] as const;

const FiniteNumberSchema = z.number().finite();

export const DeltaToneSchema = z.enum(["positive", "negative", "neutral"]);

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

export type DeltaTone = z.infer<typeof DeltaToneSchema>;

export const ChartSpecSchema = z.object({
  title: z.string().min(1).max(160),
  subtitle: z.string().max(240).optional(),
  type: z.enum(["bar", "line", "scatter", "metric"]),
  xLabel: z.string().max(80).optional(),
  yLabel: z.string().max(80).optional(),
  unit: z.string().max(24).optional(),
  caption: z.string().max(400).optional(),
  data: z.array(ChartDatumSchema).min(1).max(100),
});

export type ChartDatum = z.infer<typeof ChartDatumSchema>;
export type ChartSpec = z.infer<typeof ChartSpecSchema>;
