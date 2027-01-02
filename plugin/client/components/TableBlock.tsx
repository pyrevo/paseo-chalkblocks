import type { PluginCodeBlockRenderInput } from "@getpaseo/plugin/client";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import type { TableRow } from "../../shared/table.ts";
import { formatNumber } from "../lib/chart-math.ts";
import {
  computeNumericSummaries,
  filterRows,
  getOwnCellValue,
  parseTableBlock,
  sortRows,
  type SortDirection,
} from "../lib/table-engine.ts";
import { resolveChromeAccent } from "../lib/theme-colors.ts";
import { BlockFrame } from "./BlockFrame.tsx";
import { clampFontSize } from "./typography.ts";

export function TableBlock({ input }: { input: PluginCodeBlockRenderInput }) {
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<SortDirection>("asc");
  const [selectedRowId, setSelectedRowId] = useState<number | null>(null);

  useEffect(() => {
    setQuery("");
    setSortKey(null);
    setSortDir("asc");
    setSelectedRowId(null);
  }, [input.code]);

  const parsed = useMemo(
    () => (input.closed ? parseTableBlock(input.code) : null),
    [input.code, input.closed],
  );

  const rowIds = useMemo(() => {
    const map = new WeakMap<TableRow, number>();
    if (parsed && parsed.ok) {
      parsed.value.rows.forEach((row, index) => {
        map.set(row, index);
      });
    }
    return map;
  }, [parsed]);

  const processedRows = useMemo(() => {
    if (!parsed || !parsed.ok) return [];
    const filtered = filterRows(parsed.value.rows, parsed.value.columns, query);
    return sortKey ? sortRows(filtered, sortKey, sortDir) : filtered;
  }, [parsed, query, sortKey, sortDir]);

  const summaries = useMemo(() => {
    if (!parsed || !parsed.ok) return [];
    return computeNumericSummaries(processedRows, parsed.value.columns);
  }, [parsed, processedRows]);

  if (!input.closed || !parsed) {
    return (
      <BlockFrame
        badge="TABLE"
        rawCode={input.code}
        closed={input.closed}
        phase={input.phase}
        theme={input.theme}
        compact={input.layout.compact}
      />
    );
  }

  if (!parsed.ok) {
    return (
      <BlockFrame
        badge="TABLE"
        rawCode={input.code}
        closed={true}
        phase={input.phase}
        parseError={parsed.error}
        theme={input.theme}
        compact={input.layout.compact}
      />
    );
  }

  const spec = parsed.value;
  const { theme, layout } = input;
  const fontSm = theme.fontSize?.sm ?? 12;
  const fontXs = clampFontSize(fontSm - 1);
  const colWidth = layout.compact ? 110 : 140;
  const accentHeader = resolveChromeAccent(theme, "text", theme.colors.surface2).accent;
  const accentDetail = resolveChromeAccent(theme, "text", theme.colors.surface0).accent;
  const selectedRow =
    selectedRowId !== null ? spec.rows[selectedRowId] : undefined;

  function toggleSort(columnKey: string) {
    if (sortKey === columnKey) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(columnKey);
    setSortDir("asc");
  }

  return (
    <BlockFrame
      badge="TABLE"
      title={spec.title}
      subtitle={`${processedRows.length} of ${spec.rows.length} rows`}
      rawCode={input.code}
      closed={true}
      phase={input.phase}
      theme={theme}
      compact={layout.compact}
    >
      <View style={{ gap: 10 }}>
        <TextInput
          value={query}
          onChangeText={(text) => {
            setQuery(text);
          }}
          placeholder="Filter rows..."
          placeholderTextColor={theme.colors.foregroundMuted}
          style={{
            paddingHorizontal: 10,
            paddingVertical: 7,
            borderRadius: 6,
            borderWidth: 1,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface0,
            color: theme.colors.foreground,
            fontSize: fontSm,
          }}
        />

        <ScrollView
          horizontal
          nestedScrollEnabled
          style={{ borderRadius: 6, borderWidth: 1, borderColor: theme.colors.border }}
        >
          <View>
            <View
              style={{
                flexDirection: "row",
                backgroundColor: theme.colors.surface2,
                borderBottomWidth: 1,
                borderBottomColor: theme.colors.border,
              }}
            >
              {spec.columns.map((col) => {
                const active = sortKey === col.key;
                const arrow = active ? (sortDir === "asc" ? " ▲" : " ▼") : "";
                return (
                  <Pressable
                    key={col.key}
                    accessibilityRole="button"
                    onPress={() => toggleSort(col.key)}
                    style={{
                      width: colWidth,
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                    }}
                  >
                    <Text
                      style={{
                        color: active ? accentHeader : theme.colors.foreground,
                        fontSize: fontSm,
                        fontWeight: "600",
                        textAlign: col.align ?? "left",
                      }}
                      numberOfLines={1}
                    >
                      {col.label}
                      {arrow}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <ScrollView nestedScrollEnabled style={{ maxHeight: 280 }}>
              {processedRows.length === 0 ? (
                <View style={{ padding: 12 }}>
                  <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontSm }}>
                    {spec.rows.length === 0 ? "No rows." : "No matching rows."}
                  </Text>
                </View>
              ) : (
                processedRows.map((row, rowIdx) => {
                  const stableId = rowIds.get(row) ?? rowIdx;
                  const selected = selectedRowId === stableId;
                  return (
                    <Pressable
                      key={`row-${stableId}`}
                      accessibilityRole="button"
                      onPress={() => setSelectedRowId(selected ? null : stableId)}
                      style={{
                        flexDirection: "row",
                        backgroundColor: selected
                          ? theme.colors.surface2
                          : rowIdx % 2 === 0
                            ? theme.colors.surface0
                            : theme.colors.surface1,
                        borderBottomWidth: 1,
                        borderBottomColor: theme.colors.border,
                      }}
                    >
                      {spec.columns.map((col) => {
                        const raw = getOwnCellValue(row, col.key);
                        const display = raw === null || raw === undefined ? "—" : String(raw);
                        return (
                          <View
                            key={`${stableId}-${col.key}`}
                            style={{ width: colWidth, paddingHorizontal: 10, paddingVertical: 7 }}
                          >
                            <Text
                              style={{
                                color:
                                  raw === null || raw === undefined
                                    ? theme.colors.foregroundMuted
                                    : theme.colors.foreground,
                                fontSize: fontSm,
                                textAlign: col.align ?? "left",
                              }}
                              numberOfLines={2}
                            >
                              {display}
                            </Text>
                          </View>
                        );
                      })}
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </View>
        </ScrollView>

        {selectedRow ? (
          <View
            style={{
              padding: 10,
              borderRadius: 6,
              backgroundColor: theme.colors.surface0,
              borderWidth: 1,
              borderColor: theme.colors.border,
              gap: 4,
            }}
          >
            <Text style={{ color: accentDetail, fontSize: fontSm, fontWeight: "600" }}>
              Row detail
            </Text>
            {spec.columns.map((col) => {
              const raw = getOwnCellValue(selectedRow, col.key);
              return (
                <Text
                  key={`detail-${col.key}`}
                  selectable
                  style={{ color: theme.colors.foreground, fontSize: fontSm }}
                >
                  <Text style={{ color: theme.colors.foregroundMuted }}>{col.label}: </Text>
                  {raw === null || raw === undefined ? "—" : String(raw)}
                </Text>
              );
            })}
          </View>
        ) : null}

        {summaries.length > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {summaries.map((summary) => (
              <View
                key={`sum-${summary.key}`}
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: 6,
                  backgroundColor: theme.colors.surface2,
                }}
              >
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontXs }}>
                  {summary.key}: min {formatNumber(summary.min)} • max {formatNumber(summary.max)} • mean{" "}
                  {formatNumber(summary.mean)} (n={summary.count})
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {spec.caption ? (
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontSm, fontStyle: "italic" }}>
            {spec.caption}
          </Text>
        ) : null}
      </View>
    </BlockFrame>
  );
}
