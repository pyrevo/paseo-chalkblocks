import {
  FlowSpecSchema,
  type FlowEmphasis,
  type FlowNode,
  type FlowSpec,
} from "../../shared/flow.ts";
import { parseJsonBlock, type ParseResult } from "./parse.ts";

export function parseFlowBlock(raw: string): ParseResult<FlowSpec> {
  return parseJsonBlock(raw, FlowSpecSchema);
}

export function resolveFlowNodeEmphasis(
  node: FlowNode,
  index: number,
  total: number,
): FlowEmphasis {
  if (node.emphasis) return node.emphasis;
  if (index === 0 || index === total - 1) return "accent";
  return "neutral";
}
