import {
  TraceSpecSchema,
  type TraceSpec,
  type TraceStep,
} from "../../shared/trace.ts";
import { parseJsonBlock, type ParseResult } from "./parse.ts";

export function parseTraceBlock(raw: string): ParseResult<TraceSpec> {
  return parseJsonBlock(raw, TraceSpecSchema);
}

export function clampStepIndex(index: number, totalSteps: number): number {
  if (!Number.isFinite(index) || totalSteps <= 0) return 0;
  if (index < 0) return 0;
  if (index >= totalSteps) return totalSteps - 1;
  return Math.trunc(index);
}

export function computeChangedVariableNames(
  steps: readonly TraceStep[],
  stepIndex: number,
): Set<string> {
  const changed = new Set<string>();
  const current = steps[stepIndex];
  if (!current) return changed;

  const previous = stepIndex > 0 ? steps[stepIndex - 1] : undefined;
  const previousValues = new Map<string, string>();
  if (previous) {
    for (const variable of previous.variables) {
      previousValues.set(variable.name, variable.value);
    }
  }

  for (const variable of current.variables) {
    if (variable.changed === true) {
      changed.add(variable.name);
      continue;
    }
    if (variable.changed === false) {
      continue;
    }
    if (previous) {
      const prevValue = previousValues.get(variable.name);
      if (prevValue === undefined || prevValue !== variable.value) {
        changed.add(variable.name);
      }
    }
  }

  return changed;
}
