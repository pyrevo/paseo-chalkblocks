import { z } from "zod";

export const TABLE_LANGUAGES = ["chalk-table", "openghost-table", "og-table"] as const;

export const FORBIDDEN_TABLE_KEYS = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

const SafeKeySchema = z
  .string()
  .min(1)
  .max(64)
  .refine((key) => !FORBIDDEN_TABLE_KEYS.has(key), {
    message: "Forbidden object key.",
  });

export const TableColumnSchema = z.object({
  key: SafeKeySchema,
  label: z.string().min(1).max(80),
  align: z.enum(["left", "right", "center"]).optional(),
});

export const TableCellSchema = z.union([
  z.string().max(500),
  z.number().finite(),
  z.boolean(),
  z.null(),
]);

export const TableRowSchema = z
  .record(SafeKeySchema, TableCellSchema)
  .refine((row) => Object.keys(row).length <= 50, {
    message: "Row exceeds maximum of 50 keys.",
  });

export const TableSpecSchema = z
  .object({
    title: z.string().min(1).max(160),
    caption: z.string().max(400).optional(),
    columns: z.array(TableColumnSchema).min(1).max(20),
    rows: z.array(TableRowSchema).max(500),
  })
  .superRefine((spec, ctx) => {
    const seen = new Set<string>();
    for (const [index, col] of spec.columns.entries()) {
      if (seen.has(col.key)) {
        ctx.addIssue({
          code: "custom",
          path: ["columns", index, "key"],
          message: `Duplicate column key "${col.key}".`,
        });
      }
      seen.add(col.key);
    }
  });

export type TableColumn = z.infer<typeof TableColumnSchema>;
export type TableCell = z.infer<typeof TableCellSchema>;
export type TableRow = z.infer<typeof TableRowSchema>;
export type TableSpec = z.infer<typeof TableSpecSchema>;
