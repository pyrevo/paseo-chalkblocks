import { z } from "zod";

export const EXPLAIN_LANGUAGES = ["chalk-explain", "openghost-explain", "og-explain"] as const;

export const ExplainLegendItemSchema = z.object({
  symbol: z.string().min(1).max(40),
  meaning: z.string().min(1).max(200),
});

export const ExplainFormulaSchema = z.object({
  expression: z.string().min(1).max(240),
  legend: z.array(ExplainLegendItemSchema).max(20).optional(),
});

export const ExplainFlowNodeSchema = z.object({
  label: z.string().min(1).max(80),
  detail: z.string().max(240).optional(),
});

export const ExplainSpecSchema = z.object({
  title: z.string().min(1).max(160),
  summary: z.string().min(1).max(600),
  intuition: z.string().max(500).optional(),
  formula: ExplainFormulaSchema.optional(),
  flow: z.array(ExplainFlowNodeSchema).min(1).max(12).optional(),
  takeaways: z.array(z.string().min(1).max(240)).max(12).optional(),
  pitfalls: z.array(z.string().min(1).max(240)).max(12).optional(),
});

export type ExplainSpec = z.infer<typeof ExplainSpecSchema>;
