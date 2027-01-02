import type { PluginCodeBlockRenderInput } from "@getpaseo/plugin/client";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import type { ChartSpec, DeltaTone } from "../../shared/chart.ts";
import {
  computeBarLayout,
  computeDashOffsets,
  computeHeatmapLayout,
  computeMultiSeriesPlot,
  formatNumber,
  formatUncertainty,
  normalizeAxis,
  parseChartBlock,
  resolveDeltaTone,
  type ComputedSeries,
  type UncertaintyInterval,
} from "../lib/chart-math.ts";
import {
  isLightTheme,
  resolveCategoricalSeriesColor,
  resolveHeatmapCellStyle,
  resolveReferenceLineColor,
  resolveSeriesColor,
  sampleHeatmapLegend,
} from "../lib/theme-colors.ts";
import { BlockFrame } from "./BlockFrame.tsx";
import { clampFontSize } from "./typography.ts";

function resolvePlotSeriesColor(
  series: ComputedSeries,
  theme: PluginCodeBlockRenderInput["theme"],
): string {
  return series.explicitColor
    ? resolveSeriesColor(series.explicitColor, theme)
    : resolveCategoricalSeriesColor(series.paletteSlot, theme);
}

function resolveDeltaColor(
  delta: string,
  theme: PluginCodeBlockRenderInput["theme"],
  explicitTone?: DeltaTone,
): string {
  const tone = resolveDeltaTone(delta, explicitTone);
  if (tone === "negative") return theme.colors.statusDanger;
  if (tone === "positive") return theme.colors.statusSuccess;
  return theme.colors.foregroundMuted;
}

function MetricGrid({
  spec,
  theme,
  compact,
}: {
  spec: ChartSpec;
  theme: PluginCodeBlockRenderInput["theme"];
  compact: boolean;
}) {
  const fontSm = theme.fontSize?.sm ?? 12;
  const fontXl = theme.fontSize?.xl ?? 20;
  const data = spec.data ?? [];

  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {data.map((datum, idx) => (
        <View
          key={`${datum.label}-${idx}`}
          style={{
            flexGrow: 1,
            minWidth: compact ? 110 : 140,
            padding: 12,
            borderRadius: 8,
            backgroundColor: theme.colors.surface1,
            borderWidth: 1,
            borderColor: theme.colors.border,
          }}
        >
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontSm }} numberOfLines={2}>
            {datum.label}
          </Text>
          <Text
            style={{
              color: theme.colors.foreground,
              fontSize: fontXl,
              fontWeight: "700",
              marginTop: 4,
            }}
          >
            {formatNumber(datum.value, datum.unit ?? spec.unit)}
          </Text>
          {datum.delta ? (
            <Text
              style={{
                color: resolveDeltaColor(datum.delta, theme, datum.deltaTone),
                fontSize: fontSm,
                fontWeight: "500",
                marginTop: 2,
              }}
            >
              {datum.delta}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

function BarView({
  spec,
  theme,
  selectedIndex,
  onSelect,
}: {
  spec: ChartSpec;
  theme: PluginCodeBlockRenderInput["theme"];
  selectedIndex: number | null;
  onSelect: (index: number | null) => void;
}) {
  const layout = useMemo(() => computeBarLayout(spec), [spec]);
  const fontSm = theme.fontSize?.sm ?? 12;
  const fontXs = clampFontSize(fontSm - 1);
  const hasNegative = layout.min < 0;
  const accent = resolveSeriesColor("accent", theme);
  const danger = resolveSeriesColor("danger", theme);

  return (
    <View style={{ gap: 6 }}>
      {layout.bars.map((bar) => {
        const selected = selectedIndex === bar.index;
        const barColor = bar.isNegative ? danger : accent;
        const widthPercent = `${Math.max(bar.ratio === 0 ? 0 : 2, Math.round(bar.ratio * 100))}%` as const;
        return (
          <Pressable
            key={`${bar.label}-${bar.index}`}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onSelect(selected ? null : bar.index)}
            style={{
              gap: 4,
              padding: 6,
              borderRadius: 6,
              backgroundColor: selected ? theme.colors.surface2 : "transparent",
            }}
          >
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <Text
                style={{ color: theme.colors.foreground, fontSize: fontSm, flexShrink: 1 }}
                numberOfLines={2}
              >
                {hasNegative ? (bar.isNegative ? "− " : bar.value > 0 ? "+ " : "  ") : ""}
                {bar.label}
              </Text>
              <Text style={{ color: theme.colors.foreground, fontSize: fontSm, fontWeight: "600" }}>
                {formatNumber(bar.value, bar.unit ?? spec.unit)}
                {bar.uncertainty ? (
                  <Text style={{ color: theme.colors.foregroundMuted, fontWeight: "400" }}>
                    {` ${formatUncertainty(bar.uncertainty, bar.unit ?? spec.unit)}`}
                  </Text>
                ) : null}
                {bar.delta ? (
                  <Text style={{ color: resolveDeltaColor(bar.delta, theme, bar.deltaTone) }}>
                    {` (${bar.delta})`}
                  </Text>
                ) : null}
              </Text>
            </View>
            {layout.hasUncertainty &&
            bar.lowRatio !== undefined &&
            bar.highRatio !== undefined ? (() => {
              const barPct = Math.round(bar.ratio * 1000) / 10;
              const lowPct = Math.round(bar.lowRatio * 1000) / 10;
              const highPct = Math.round(bar.highRatio * 1000) / 10;
              const spanPct = Math.max(0, highPct - lowPct);
              return (
                <View style={{ height: 12, justifyContent: "center" }}>
                  <View
                    style={{
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: theme.colors.surface1,
                      overflow: "hidden",
                    }}
                  >
                    <View
                      style={{
                        height: "100%",
                        width: `${barPct}%`,
                        backgroundColor: barColor,
                        borderRadius: 4,
                      }}
                    />
                  </View>
                  <View
                    pointerEvents="none"
                    style={{
                      position: "absolute",
                      left: `${lowPct}%`,
                      width: `${spanPct}%`,
                      top: 5.25,
                      height: 1.5,
                      backgroundColor: theme.colors.foreground,
                      opacity: 0.85,
                    }}
                  />
                  {!bar.lowClipped ? (
                    <View
                      pointerEvents="none"
                      style={{
                        position: "absolute",
                        left: `${lowPct}%`,
                        top: 2,
                        width: 1.5,
                        height: 8,
                        marginLeft: -0.75,
                        backgroundColor: theme.colors.foreground,
                        opacity: 0.85,
                      }}
                    />
                  ) : null}
                  <View
                    pointerEvents="none"
                    style={{
                      position: "absolute",
                      left: `${highPct}%`,
                      top: 2,
                      width: 1.5,
                      height: 8,
                      marginLeft: -0.75,
                      backgroundColor: theme.colors.foreground,
                      opacity: 0.85,
                    }}
                  />
                </View>
              );
            })() : (
              <View
                style={{
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: theme.colors.surface1,
                  overflow: "hidden",
                }}
              >
                <View
                  style={{
                    height: "100%",
                    width: widthPercent,
                    backgroundColor: barColor,
                    borderRadius: 4,
                  }}
                />
              </View>
            )}
            {selected ? (
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontXs }}>
                Share of absolute total: {bar.sharePercent}%{bar.group ? ` • Group: ${bar.group}` : ""}
                {bar.uncertainty ? ` • ${formatUncertainty(bar.uncertainty, bar.unit ?? spec.unit)}` : ""}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontXs, marginTop: 2 }}>
        Range: {formatNumber(layout.min, spec.unit)} to {formatNumber(layout.max, spec.unit)}
        {hasNegative ? " • Bars show magnitude (+ / −)" : ""}
        {layout.bars.some((b) => b.lowClipped) ? " • Interval crosses 0 (capped at axis)" : ""}
        {spec.yLabel ? ` • ${spec.yLabel}` : ""}
      </Text>
    </View>
  );
}

function HistogramView({
  spec,
  theme,
  compact,
  selectedIndex,
  onSelect,
}: {
  spec: ChartSpec;
  theme: PluginCodeBlockRenderInput["theme"];
  compact: boolean;
  selectedIndex: number | null;
  onSelect: (index: number | null) => void;
}) {
  const layout = useMemo(() => computeBarLayout(spec), [spec]);
  const fontSm = theme.fontSize?.sm ?? 12;
  const fontXs = clampFontSize(fontSm - 1);
  const barAreaHeight = compact ? 120 : 150;
  const hasNegative = layout.min < 0;
  const shouldScroll = layout.bars.length > 6;
  const minBinWidth = compact ? 42 : 48;
  const selectedBar = selectedIndex !== null ? layout.bars[selectedIndex] : undefined;
  const accent = resolveSeriesColor("accent", theme);
  const danger = resolveSeriesColor("danger", theme);
  const warning = resolveSeriesColor("warning", theme);

  const chartBody = (
    <View style={{ gap: 4 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "flex-end",
          gap: 4,
          height: barAreaHeight,
          paddingTop: 18,
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.border,
        }}
      >
        {layout.bars.map((bar) => {
          const selected = selectedIndex === bar.index;
          const heightPx = Math.max(bar.ratio === 0 ? 0 : 4, Math.round(bar.ratio * (barAreaHeight - 24)));
          const barColor = selected
            ? warning
            : bar.isNegative
              ? danger
              : accent;
          return (
            <Pressable
              key={`bin-${bar.index}-${bar.label}`}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`${bar.label}: ${bar.value}`}
              hitSlop={8}
              onPress={() => onSelect(selected ? null : bar.index)}
              style={{
                ...(shouldScroll ? { width: minBinWidth } : { flex: 1 }),
                minHeight: 28,
                alignItems: "center",
                justifyContent: "flex-end",
                gap: 2,
              }}
            >
              <Text
                numberOfLines={1}
                style={{
                  color: selected ? theme.colors.foreground : theme.colors.foregroundMuted,
                  fontSize: fontXs,
                }}
              >
                {bar.isNegative ? `−${formatNumber(Math.abs(bar.value))}` : formatNumber(bar.value)}
              </Text>
              <View
                style={{
                  width: "100%",
                  height: heightPx,
                  borderTopLeftRadius: 4,
                  borderTopRightRadius: 4,
                  backgroundColor: barColor,
                  opacity: selected ? 1 : 0.85,
                }}
              />
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: "row", gap: 4 }}>
        {layout.bars.map((bar) => (
          <Text
            key={`bin-lbl-${bar.index}`}
            numberOfLines={1}
            style={{
              ...(shouldScroll ? { width: minBinWidth } : { flex: 1 }),
              textAlign: "center",
              color: theme.colors.foregroundMuted,
              fontSize: fontXs,
            }}
          >
            {bar.label}
          </Text>
        ))}
      </View>
    </View>
  );

  return (
    <View style={{ gap: 6 }}>
      {spec.yLabel ? (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontXs }}>{spec.yLabel}</Text>
      ) : null}
      {shouldScroll ? (
        <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false}>
          {chartBody}
        </ScrollView>
      ) : (
        chartBody
      )}
      {selectedBar ? (
        <Text style={{ color: theme.colors.foreground, fontSize: fontSm }}>
          Bin {selectedBar.label}: {formatNumber(selectedBar.value, selectedBar.unit ?? spec.unit)} (
          {selectedBar.sharePercent}% of {hasNegative ? "absolute total" : "total"})
        </Text>
      ) : null}
      {spec.xLabel ? (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontXs, textAlign: "right" }}>
          {spec.xLabel}
        </Text>
      ) : null}
    </View>
  );
}

function HeatmapView({
  spec,
  theme,
  compact,
  selectedKey,
  onSelect,
}: {
  spec: ChartSpec;
  theme: PluginCodeBlockRenderInput["theme"];
  compact: boolean;
  selectedKey: string | null;
  onSelect: (key: string | null) => void;
}) {
  const layout = useMemo(() => computeHeatmapLayout(spec), [spec]);
  const fontSm = theme.fontSize?.sm ?? 12;
  const fontXs = clampFontSize(fontSm - 1);
  const labelWidth = compact ? 64 : 96;
  const cellWidth = compact ? 52 : 76;
  const light = isLightTheme(theme);
  const isConstant = layout.min === layout.max;
  const legendSwatches = useMemo(
    () =>
      isConstant
        ? [
            resolveHeatmapCellStyle(layout.min === 0 ? 0 : 0.6, layout.min < 0, false, theme)
              .backgroundColor,
          ]
        : sampleHeatmapLegend(layout.isDiverging, theme, 9),
    [isConstant, layout.isDiverging, layout.min, theme],
  );
  const absMax = Math.max(Math.abs(layout.min), Math.abs(layout.max));
  const scaleLabel = isConstant
    ? "Constant scale"
    : layout.isDiverging
      ? light
        ? "Diverging scale (RdBu)"
        : "Diverging scale (Coolwarm)"
      : light
        ? "Sequential scale (YlGnBu)"
        : "Sequential scale (Viridis)";

  let selectedCell: { rowLabel: string; colLabel: string; value: number } | undefined;
  if (selectedKey) {
    for (const row of layout.cells) {
      for (const cell of row) {
        if (`${cell.rowIndex}::${cell.colIndex}` === selectedKey) {
          selectedCell = { rowLabel: cell.rowLabel, colLabel: cell.colLabel, value: cell.value };
        }
      }
    }
  }

  return (
    <View style={{ gap: 6 }}>
      <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false}>
        <View style={{ gap: 3 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
            <View style={{ width: labelWidth }} />
            {layout.cols.map((col, cIdx) => (
              <Text
                key={`hcol-${cIdx}-${col}`}
                numberOfLines={1}
                style={{
                  width: cellWidth,
                  textAlign: "center",
                  color: theme.colors.foregroundMuted,
                  fontSize: fontXs,
                  fontWeight: "600",
                }}
              >
                {col}
              </Text>
            ))}
          </View>
          {layout.cells.map((row, rIdx) => (
            <View key={`hrow-${rIdx}`} style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
              <Text
                numberOfLines={1}
                style={{
                  width: labelWidth,
                  paddingRight: 6,
                  textAlign: "right",
                  color: theme.colors.foregroundMuted,
                  fontSize: fontXs,
                  fontWeight: "600",
                }}
              >
                {layout.rows[rIdx] ?? ""}
              </Text>
              {row.map((cell) => {
                const key = `${cell.rowIndex}::${cell.colIndex}`;
                const selected = selectedKey === key;
                const cellStyle = resolveHeatmapCellStyle(
                  cell.intensity,
                  cell.isNegative,
                  layout.isDiverging,
                  theme,
                );
                return (
                  <Pressable
                    key={key}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`${cell.rowLabel}, ${cell.colLabel}: ${cell.value}`}
                    onPress={() => onSelect(selected ? null : key)}
                    style={{
                      width: cellWidth,
                      height: compact ? 34 : 38,
                      borderRadius: 5,
                      justifyContent: "center",
                      alignItems: "center",
                      overflow: "hidden",
                      borderWidth: selected ? 2 : 1,
                      borderColor: selected ? theme.colors.foreground : theme.colors.border,
                      backgroundColor: cellStyle.backgroundColor,
                    }}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        color: cellStyle.textColor,
                        fontSize: fontXs,
                        fontWeight: "600",
                      }}
                    >
                      {formatNumber(cell.value)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>

      {selectedCell ? (
        <Text style={{ color: theme.colors.foreground, fontSize: fontSm }}>
          {selectedCell.rowLabel} × {selectedCell.colLabel}: {formatNumber(selectedCell.value, spec.unit)}
        </Text>
      ) : null}
      <View style={{ maxWidth: 260, gap: 3 }}>
        <View
          accessibilityRole="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            height: 6,
            borderRadius: 3,
            overflow: "hidden",
            flexDirection: "row",
          }}
        >
          {legendSwatches.map((hex, idx) => (
            <View key={`swatch-${idx}`} style={{ flex: 1, backgroundColor: hex }} />
          ))}
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
          {isConstant ? (
            <Text
              numberOfLines={1}
              style={{ color: theme.colors.foregroundMuted, fontSize: fontXs, flexShrink: 1 }}
            >
              {formatNumber(layout.min, spec.unit)}
            </Text>
          ) : layout.isDiverging ? (
            <>
              <Text
                numberOfLines={1}
                style={{ color: theme.colors.foregroundMuted, fontSize: fontXs, flexShrink: 1 }}
              >
                {formatNumber(-absMax, spec.unit)}
              </Text>
              <Text
                numberOfLines={1}
                style={{ color: theme.colors.foregroundMuted, fontSize: fontXs, flexShrink: 1 }}
              >
                {formatNumber(0, spec.unit)}
              </Text>
              <Text
                numberOfLines={1}
                style={{ color: theme.colors.foregroundMuted, fontSize: fontXs, flexShrink: 1 }}
              >
                +{formatNumber(absMax, spec.unit)}
              </Text>
            </>
          ) : (
            <>
              <Text
                numberOfLines={1}
                style={{ color: theme.colors.foregroundMuted, fontSize: fontXs, flexShrink: 1 }}
              >
                {formatNumber(layout.min, spec.unit)}
              </Text>
              <Text
                numberOfLines={1}
                style={{ color: theme.colors.foregroundMuted, fontSize: fontXs, flexShrink: 1 }}
              >
                {formatNumber(layout.max, spec.unit)}
              </Text>
            </>
          )}
        </View>
      </View>
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontXs }}>
        Range: {formatNumber(layout.min, spec.unit)} to {formatNumber(layout.max, spec.unit)} • {scaleLabel}
      </Text>
    </View>
  );
}

function MultiSeriesCoordinateView({
  spec,
  theme,
  compact,
  selectedKey,
  onSelect,
}: {
  spec: ChartSpec;
  theme: PluginCodeBlockRenderInput["theme"];
  compact: boolean;
  selectedKey: string | null;
  onSelect: (key: string | null) => void;
}) {
  const [plotWidth, setPlotWidth] = useState(compact ? 290 : 520);
  const plotHeight = compact ? 190 : 230;
  const fontSm = theme.fontSize?.sm ?? 12;
  const fontXs = clampFontSize(fontSm - 1);

  const plot = useMemo(
    () => computeMultiSeriesPlot(spec, plotWidth, plotHeight),
    [spec, plotWidth, plotHeight],
  );
  const { padding } = plot;

  const innerHeight = Math.max(1, plotHeight - padding.top - padding.bottom);
  const innerWidth = Math.max(1, plotWidth - padding.left - padding.right);

  let selectedDetail:
    | {
        seriesName: string;
        label: string;
        x: number;
        y: number;
        uncertainty?: UncertaintyInterval;
      }
    | undefined;
  if (selectedKey) {
    for (const [sIdx, s] of plot.series.entries()) {
      for (const p of s.points) {
        if (`${sIdx}::${p.index}` === selectedKey) {
          selectedDetail = {
            seriesName: s.name,
            label: p.label,
            x: p.xValue,
            y: p.yValue,
            ...(p.uncertainty ? { uncertainty: p.uncertainty } : {}),
          };
        }
      }
    }
  }

  return (
    <View style={{ gap: 6 }}>
      {plot.series.length > 1 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14, alignItems: "center" }}>
          {plot.series.map((s, sIdx) => (
            <View
              key={`legend-${sIdx}-${s.name}`}
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <View
                style={{
                  width: 12,
                  height: 2,
                  borderRadius: 1,
                  backgroundColor: resolvePlotSeriesColor(s, theme),
                }}
              />
              <Text style={{ color: theme.colors.foreground, fontSize: fontSm }}>{s.name}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {spec.yLabel ? (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontXs }}>
          {spec.yLabel}
        </Text>
      ) : null}

      <View
        onLayout={(event) => {
          const measured = Math.floor(event.nativeEvent.layout.width);
          if (measured > 60 && Math.abs(measured - plotWidth) > 4) {
            setPlotWidth(measured);
          }
        }}
        style={{ height: plotHeight, width: "100%" }}
      >
        {plot.yTicks.map((tick, tIdx) => {
          const norm = normalizeAxis(tick, plot.yMin, plot.yMax);
          const top = padding.top + (1 - norm) * innerHeight;
          return (
            <View key={`ytick-${tIdx}-${tick}`} pointerEvents="none">
              <View
                style={{
                  position: "absolute",
                  left: padding.left,
                  right: padding.right,
                  top,
                  height: 1,
                  backgroundColor: theme.colors.border,
                  opacity: 0.45,
                }}
              />
              <Text
                numberOfLines={1}
                style={{
                  position: "absolute",
                  left: 0,
                  width: padding.left - 8,
                  top: top - 7,
                  textAlign: "right",
                  color: theme.colors.foregroundMuted,
                  fontSize: fontXs,
                }}
              >
                {formatNumber(tick)}
              </Text>
            </View>
          );
        })}

        {plot.series.map((s, sIdx) => {
          if (s.bandSlices.length === 0) return null;
          const color = resolvePlotSeriesColor(s, theme);
          return (
            <View
              key={`band-${sIdx}-${s.name}`}
              pointerEvents="none"
              needsOffscreenAlphaCompositing
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                right: 0,
                bottom: 0,
                opacity: 0.18,
              }}
            >
              {s.bandSlices.map((slice, idx) => (
                <View
                  key={`bs-${idx}`}
                  style={{
                    position: "absolute",
                    left: slice.left,
                    top: slice.top,
                    width: slice.width,
                    height: slice.height,
                    backgroundColor: color,
                  }}
                />
              ))}
            </View>
          );
        })}

        {plot.referenceLines.map((line) => {
          const lineColor = resolveReferenceLineColor(line.tone, theme);
          const isVertical = line.axis === "x";
          const span = isVertical ? Math.abs(line.y2 - line.y1) : Math.abs(line.x2 - line.x1);
          const dashes = line.style === "dashed" ? computeDashOffsets(span, 5, 4) : null;
          return (
            <View
              key={`ref-${line.index}-${line.axis}-${line.value}`}
              pointerEvents="none"
              style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }}
            >
              {line.style === "solid" ? (
                <View
                  style={{
                    position: "absolute",
                    left: isVertical ? line.x1 - 0.75 : line.x1,
                    top: isVertical ? line.y1 : line.y1 - 0.75,
                    width: isVertical ? 1.5 : span,
                    height: isVertical ? span : 1.5,
                    backgroundColor: lineColor,
                    opacity: 0.85,
                  }}
                />
              ) : (
                dashes?.map((seg, dIdx) => (
                  <View
                    key={`dash-${dIdx}`}
                    style={{
                      position: "absolute",
                      left: isVertical ? line.x1 - 0.75 : line.x1 + seg.offset,
                      top: isVertical ? line.y1 + seg.offset : line.y1 - 0.75,
                      width: isVertical ? 1.5 : seg.length,
                      height: isVertical ? seg.length : 1.5,
                      backgroundColor: lineColor,
                      opacity: 0.85,
                    }}
                  />
                ))
              )}
            </View>
          );
        })}

        {plot.series.map((s, sIdx) => {
          const color = resolvePlotSeriesColor(s, theme);
          return (
            <View
              key={`series-${sIdx}-${s.name}`}
              pointerEvents="box-none"
              style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }}
            >
              {s.segments.map((seg, idx) => {
                const midX = (seg.x1 + seg.x2) / 2;
                const midY = (seg.y1 + seg.y2) / 2;
                return (
                  <View
                    key={`seg-${idx}`}
                    pointerEvents="none"
                    style={{
                      position: "absolute",
                      left: midX - seg.length / 2,
                      top: midY - 1,
                      width: seg.length,
                      height: 2,
                      backgroundColor: color,
                      transform: [{ rotate: `${seg.angleDeg}deg` }],
                    }}
                  />
                );
              })}

              {s.points.map((point) => {
                if (
                  !point.showWhisker ||
                  point.lowPy === undefined ||
                  point.highPy === undefined
                ) {
                  return null;
                }
                const topPy = Math.min(point.highPy, point.lowPy);
                const stemHeight = Math.max(0, Math.abs(point.lowPy - point.highPy));
                return (
                  <View
                    key={`err-${point.index}`}
                    pointerEvents="none"
                    style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }}
                  >
                    {stemHeight > 0 ? (
                      <>
                        <View
                          style={{
                            position: "absolute",
                            left: point.px - 0.75,
                            top: topPy,
                            width: 1.5,
                            height: stemHeight,
                            backgroundColor: color,
                            opacity: 0.85,
                          }}
                        />
                        <View
                          style={{
                            position: "absolute",
                            left: point.px - 3,
                            top: topPy - 0.75,
                            width: 6,
                            height: 1.5,
                            backgroundColor: color,
                            opacity: 0.85,
                          }}
                        />
                        <View
                          style={{
                            position: "absolute",
                            left: point.px - 3,
                            top: topPy + stemHeight - 0.75,
                            width: 6,
                            height: 1.5,
                            backgroundColor: color,
                            opacity: 0.85,
                          }}
                        />
                      </>
                    ) : (
                      <View
                        style={{
                          position: "absolute",
                          left: point.px - 3,
                          top: topPy - 0.75,
                          width: 6,
                          height: 1.5,
                          backgroundColor: color,
                          opacity: 0.85,
                        }}
                      />
                    )}
                  </View>
                );
              })}

              {s.points.map((point) => {
                const key = `${sIdx}::${point.index}`;
                const selected = selectedKey === key;
                const dotSize = selected ? 10 : 6;
                return (
                  <Pressable
                    key={`pt-${point.index}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${s.name} ${point.label}: ${point.yValue}`}
                    hitSlop={16}
                    onPress={() => onSelect(selected ? null : key)}
                    style={{
                      position: "absolute",
                      left: point.px - dotSize / 2,
                      top: point.py - dotSize / 2,
                      width: dotSize,
                      height: dotSize,
                      borderRadius: dotSize / 2,
                      backgroundColor: color,
                      borderWidth: 1,
                      borderColor: theme.colors.surface0,
                    }}
                  />
                );
              })}

              {s.endPoint &&
              s.endLabel &&
              !(
                spec.type === "scatter" &&
                (plot.annotations.length > 0 || plot.referenceLines.length > 0)
              ) ? (
                <Text
                  pointerEvents="none"
                  style={{
                    position: "absolute",
                    left: padding.left + innerWidth + 8,
                    top: s.endLabelY - 8,
                    width: padding.right - 10,
                    color: theme.colors.foreground,
                    fontSize: fontXs,
                    fontWeight: "600",
                  }}
                  numberOfLines={1}
                >
                  {s.endLabel}
                </Text>
              ) : null}
            </View>
          );
        })}

        {plot.referenceLines.map((line) => {
          if (!line.label) return null;
          const lineColor = resolveReferenceLineColor(line.tone, theme);
          return (
            <Text
              key={`ref-lbl-${line.index}-${line.axis}-${line.value}`}
              pointerEvents="none"
              numberOfLines={1}
              style={{
                position: "absolute",
                left: line.label.left,
                top: line.label.top,
                width: line.label.maxWidth,
                textAlign: line.label.align,
                color: lineColor,
                fontSize: fontXs,
                fontWeight: "600",
              }}
            >
              {line.label.text}
            </Text>
          );
        })}

        {plot.annotations.map((ann) => (
          <Text
            key={`ann-${ann.seriesIndex}-${ann.pointIndex}`}
            pointerEvents="none"
            numberOfLines={1}
            style={{
              position: "absolute",
              left: ann.left,
              top: ann.top,
              width: ann.maxWidth,
              textAlign: ann.align,
              color: theme.colors.foreground,
              fontSize: fontXs,
              fontWeight: "600",
            }}
          >
            {ann.text}
          </Text>
        ))}

        {plot.xTicks.map((tick, tIdx) => {
          const norm = normalizeAxis(tick, plot.xMin, plot.xMax);
          const left = padding.left + norm * innerWidth;
          return (
            <Text
              key={`xtick-${tIdx}-${tick}`}
              pointerEvents="none"
              numberOfLines={1}
              style={{
                position: "absolute",
                left: Math.max(0, left - 20),
                width: 40,
                top: plotHeight - padding.bottom + 6,
                textAlign: "center",
                color: theme.colors.foregroundMuted,
                fontSize: fontXs,
              }}
            >
              {formatNumber(tick)}
            </Text>
          );
        })}
      </View>

      {spec.xLabel ? (
        <Text
          style={{
            color: theme.colors.foregroundMuted,
            fontSize: fontXs,
            textAlign: "right",
            paddingRight: padding.right - 8,
          }}
        >
          {spec.xLabel}
        </Text>
      ) : null}

      {selectedDetail ? (
        <Text style={{ color: theme.colors.foreground, fontSize: fontSm }}>
          {selectedDetail.seriesName} • {selectedDetail.label}: ({formatNumber(selectedDetail.x)},{" "}
          {formatNumber(selectedDetail.y, spec.unit)})
          {selectedDetail.uncertainty
            ? ` • ${formatUncertainty(selectedDetail.uncertainty, spec.unit)}`
            : ""}
        </Text>
      ) : null}
    </View>
  );
}

function parseSelectedIndex(selectedKey: string | null): number | null {
  if (selectedKey === null || !/^\d+$/.test(selectedKey)) return null;
  const parsed = Number(selectedKey);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function ChartBlock({ input }: { input: PluginCodeBlockRenderInput }) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  useEffect(() => {
    setSelectedKey(null);
  }, [input.code]);

  const parsed = useMemo(
    () => (input.closed ? parseChartBlock(input.code) : null),
    [input.code, input.closed],
  );

  if (!input.closed || !parsed) {
    return (
      <BlockFrame
        badge="CHART"
        variant="editorial"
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
        badge="CHART"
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
  const fontSm = input.theme.fontSize?.sm ?? 12;

  return (
    <BlockFrame
      badge={spec.type.toUpperCase()}
      variant="editorial"
      title={spec.title}
      subtitle={spec.subtitle}
      rawCode={input.code}
      closed={true}
      phase={input.phase}
      theme={input.theme}
      compact={input.layout.compact}
    >
      {spec.type === "metric" ? (
        <MetricGrid spec={spec} theme={input.theme} compact={input.layout.compact} />
      ) : spec.type === "bar" ? (
        <BarView
          spec={spec}
          theme={input.theme}
          selectedIndex={parseSelectedIndex(selectedKey)}
          onSelect={(idx) => setSelectedKey(idx === null ? null : String(idx))}
        />
      ) : spec.type === "histogram" ? (
        <HistogramView
          spec={spec}
          theme={input.theme}
          compact={input.layout.compact}
          selectedIndex={parseSelectedIndex(selectedKey)}
          onSelect={(idx) => setSelectedKey(idx === null ? null : String(idx))}
        />
      ) : spec.type === "heatmap" ? (
        <HeatmapView
          spec={spec}
          theme={input.theme}
          compact={input.layout.compact}
          selectedKey={selectedKey}
          onSelect={setSelectedKey}
        />
      ) : (
        <MultiSeriesCoordinateView
          spec={spec}
          theme={input.theme}
          compact={input.layout.compact}
          selectedKey={selectedKey}
          onSelect={setSelectedKey}
        />
      )}
      {spec.caption ? (
        <Text
          style={{
            color: input.theme.colors.foregroundMuted,
            fontSize: fontSm,
            marginTop: 6,
            fontStyle: "italic",
          }}
        >
          {spec.caption}
        </Text>
      ) : null}
    </BlockFrame>
  );
}
