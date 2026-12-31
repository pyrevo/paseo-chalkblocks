import { z } from "zod";

export const FLOW_LANGUAGES = ["chalk-flow", "openghost-flow", "og-flow"] as const;

export const FlowEmphasisSchema = z.enum([
  "accent",
  "neutral",
  "success",
  "warning",
  "danger",
]);

export const FlowNodeSchema = z.object({
  label: z.string().trim().min(1).max(60),
  detail: z.string().trim().max(120).optional(),
  emphasis: FlowEmphasisSchema.optional(),
});

export const FlowSpecSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  caption: z.string().trim().max(300).optional(),
  direction: z.enum(["horizontal", "vertical"]).optional(),
  nodes: z.array(FlowNodeSchema).min(2).max(10),
});

export type FlowEmphasis = z.infer<typeof FlowEmphasisSchema>;
export type FlowNode = z.infer<typeof FlowNodeSchema>;
export type FlowSpec = z.infer<typeof FlowSpecSchema>;
