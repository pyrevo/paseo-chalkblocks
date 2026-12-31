import { parseChartBlock } from "./chart-math.ts";
import { parseExplainBlock } from "./explain-model.ts";
import { parseFlowBlock } from "./flow-model.ts";
import { parseInteractiveBlock } from "./interactive-engine.ts";
import { parseTableBlock } from "./table-engine.ts";
import { parseTraceBlock } from "./trace-engine.ts";

export type OpenGhostBlockKind = "flow" | "chart" | "table" | "trace" | "explain" | "interactive";

const TRACE_KEYS = new Set(["title", "language", "code", "steps"]);
const TABLE_KEYS = new Set(["title", "caption", "columns", "rows"]);
const CHART_KEYS = new Set([
  "title",
  "subtitle",
  "type",
  "xLabel",
  "yLabel",
  "unit",
  "caption",
  "data",
  "series",
  "matrix",
]);
const EXPLAIN_KEYS = new Set([
  "title",
  "summary",
  "intuition",
  "formula",
  "flow",
  "takeaways",
  "pitfalls",
]);
const FLOW_KEYS = new Set(["title", "caption", "direction", "nodes"]);
const INTERACTIVE_KEYS = new Set([
  "title",
  "subtitle",
  "params",
  "plot",
  "bars",
  "outputs",
  "presets",
  "caption",
]);

function hasOnlyKeys(obj: Record<string, unknown>, allowed: ReadonlySet<string>): boolean {
  const keys = Object.keys(obj);
  return keys.length > 0 && keys.every((key) => allowed.has(key));
}

function hasExplainDiscriminator(obj: Record<string, unknown>): boolean {
  return (
    Object.hasOwn(obj, "intuition") ||
    Object.hasOwn(obj, "formula") ||
    Object.hasOwn(obj, "flow") ||
    Object.hasOwn(obj, "takeaways") ||
    Object.hasOwn(obj, "pitfalls")
  );
}

function hasFlowDiscriminator(obj: Record<string, unknown>): boolean {
  if (Object.hasOwn(obj, "direction")) return true;
  const nodes = obj.nodes;
  if (!Array.isArray(nodes)) return false;
  return nodes.some(
    (node) =>
      typeof node === "object" &&
      node !== null &&
      (Object.hasOwn(node, "detail") || Object.hasOwn(node, "emphasis")),
  );
}

export function detectOpenGhostJson(raw: string): OpenGhostBlockKind | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return null;
  }

  const obj = parsed as Record<string, unknown>;

  if (
    hasOnlyKeys(obj, TRACE_KEYS) &&
    Object.hasOwn(obj, "code") &&
    Object.hasOwn(obj, "steps") &&
    parseTraceBlock(raw).ok
  ) {
    return "trace";
  }

  if (
    hasOnlyKeys(obj, TABLE_KEYS) &&
    Object.hasOwn(obj, "columns") &&
    Object.hasOwn(obj, "rows") &&
    parseTableBlock(raw).ok
  ) {
    return "table";
  }

  if (
    hasOnlyKeys(obj, CHART_KEYS) &&
    Object.hasOwn(obj, "type") &&
    (Object.hasOwn(obj, "data") || Object.hasOwn(obj, "series") || Object.hasOwn(obj, "matrix")) &&
    parseChartBlock(raw).ok
  ) {
    return "chart";
  }

  if (
    hasOnlyKeys(obj, EXPLAIN_KEYS) &&
    Object.hasOwn(obj, "title") &&
    Object.hasOwn(obj, "summary") &&
    hasExplainDiscriminator(obj) &&
    parseExplainBlock(raw).ok
  ) {
    return "explain";
  }

  if (
    hasOnlyKeys(obj, FLOW_KEYS) &&
    Object.hasOwn(obj, "nodes") &&
    hasFlowDiscriminator(obj) &&
    parseFlowBlock(raw).ok
  ) {
    return "flow";
  }

  if (
    hasOnlyKeys(obj, INTERACTIVE_KEYS) &&
    Object.hasOwn(obj, "params") &&
    Object.hasOwn(obj, "outputs") &&
    parseInteractiveBlock(raw).ok
  ) {
    return "interactive";
  }

  return null;
}
