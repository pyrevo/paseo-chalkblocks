import { z } from "zod";

export const TRACE_LANGUAGES = ["chalk-trace", "openghost-trace", "og-trace"] as const;

export const TraceVariableSchema = z.object({
  name: z.string().min(1).max(80),
  value: z.string().max(240),
  type: z.string().max(60).optional(),
  changed: z.boolean().optional(),
});

export const TraceStepSchema = z.object({
  line: z.number().int().min(1),
  explanation: z.string().min(1).max(500),
  variables: z.array(TraceVariableSchema).max(40),
  stack: z.array(z.string().min(1).max(120)).max(20).optional(),
  output: z.string().max(500).optional(),
});

export const TraceSpecSchema = z
  .object({
    title: z.string().min(1).max(160),
    language: z.string().max(40).optional(),
    code: z.array(z.string().max(240)).min(1).max(200),
    steps: z.array(TraceStepSchema).min(1).max(200),
  })
  .superRefine((spec, ctx) => {
    for (const [index, step] of spec.steps.entries()) {
      if (step.line > spec.code.length) {
        ctx.addIssue({
          code: "custom",
          path: ["steps", index, "line"],
          message: `Line ${step.line} exceeds code length (${spec.code.length}).`,
        });
      }
    }
  });

export type TraceVariable = z.infer<typeof TraceVariableSchema>;
export type TraceStep = z.infer<typeof TraceStepSchema>;
export type TraceSpec = z.infer<typeof TraceSpecSchema>;
