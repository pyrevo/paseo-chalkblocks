import { ExplainSpecSchema, type ExplainSpec } from "../../shared/explain.ts";
import { parseJsonBlock, type ParseResult } from "./parse.ts";

export function parseExplainBlock(raw: string): ParseResult<ExplainSpec> {
  return parseJsonBlock(raw, ExplainSpecSchema);
}
