import {
  FORBIDDEN_TABLE_KEYS,
  TableSpecSchema,
  type TableCell,
  type TableColumn,
  type TableRow,
  type TableSpec,
} from "../../shared/table.ts";
import { parseJsonBlock, type ParseResult } from "./parse.ts";

function findForbiddenRawRowKey(raw: string): string | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== "object" || parsed === null) return null;
    const rows = (parsed as Record<string, unknown>).rows;
    if (!Array.isArray(rows)) return null;
    for (const row of rows) {
      if (typeof row !== "object" || row === null) continue;
      for (const key of Object.getOwnPropertyNames(row)) {
        if (FORBIDDEN_TABLE_KEYS.has(key)) {
          return key;
        }
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function parseTableBlock(raw: string): ParseResult<TableSpec> {
  const forbidden = findForbiddenRawRowKey(raw);
  if (forbidden) {
    return {
      ok: false,
      error: `Invalid block (rows): forbidden key "${forbidden}".`,
    };
  }
  return parseJsonBlock(raw, TableSpecSchema);
}

export function getOwnCellValue(row: TableRow, key: string): TableCell | undefined {
  return Object.hasOwn(row, key) ? row[key] : undefined;
}

export function filterRows(
  rows: readonly TableRow[],
  columns: readonly TableColumn[],
  query: string,
): TableRow[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [...rows];

  return rows.filter((row) =>
    columns.some((col) => {
      const value = getOwnCellValue(row, col.key);
      if (value === null || value === undefined) return false;
      return String(value).toLowerCase().includes(normalized);
    }),
  );
}

export type SortDirection = "asc" | "desc";

export function sortRows(
  rows: readonly TableRow[],
  columnKey: string,
  direction: SortDirection,
): TableRow[] {
  const factor = direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const av = getOwnCellValue(a, columnKey);
    const bv = getOwnCellValue(b, columnKey);
    const aMissing = av === null || av === undefined;
    const bMissing = bv === null || bv === undefined;
    if (aMissing && bMissing) return 0;
    if (aMissing) return 1;
    if (bMissing) return -1;

    if (typeof av === "number" && typeof bv === "number") {
      return (av - bv) * factor;
    }

    return String(av).localeCompare(String(bv), undefined, {
      numeric: true,
      sensitivity: "base",
    }) * factor;
  });
}

export interface ColumnNumericSummary {
  key: string;
  count: number;
  min: number;
  max: number;
  mean: number;
}

export function computeNumericSummaries(
  rows: readonly TableRow[],
  columns: readonly TableColumn[],
): ColumnNumericSummary[] {
  const summaries: ColumnNumericSummary[] = [];

  for (const col of columns) {
    const nums: number[] = [];
    for (const row of rows) {
      const value = getOwnCellValue(row, col.key);
      if (typeof value === "number" && Number.isFinite(value)) {
        nums.push(value);
      }
    }
    if (nums.length === 0) continue;

    const min = Math.min(...nums);
    const max = Math.max(...nums);
    // Overflow-safe mean: incremental average avoids Infinity when summing large finite numbers.
    let mean = 0;
    for (const [index, value] of nums.entries()) {
      mean += (value - mean) / (index + 1);
    }
    summaries.push({ key: col.key, count: nums.length, min, max, mean });
  }

  return summaries;
}
