import type { PluginCodeBlockRenderInput } from "@getpaseo/plugin/client";
import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { ChartSpec, DeltaTone, SeriesColor } from "../../shared/chart.ts";
import {
  computeBarLayout,
  computeMultiSeriesPlot,
  formatNumber,
  normalizeAxis,
  parseChartBlock,
  resolveDeltaTone,
} from "../lib/chart-math.ts";
import { BlockFrame } from "./BlockFrame.tsx";
import { clampFontSize } from "./typography.ts";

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

function resolveSeriesColor(
  color: SeriesColor,
  theme: PluginCodeBlockRenderInput["theme"],
): string {
  switch (color) {
    case "accent":
      return theme.colors.accent;
    case "warning":
      return theme.colors.statusWarning;
    case "success":
      return theme.colors.statusSuccess;
    case "danger":
      return theme.colors.statusDanger;
    case "muted":
      return theme.colors.foregroundMuted;
  }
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

  return (
    <View style={{ gap: 6 }}>
      {layout.bars.map((bar) => {
        const selected = selectedIndex === bar.index;
        const barColor = bar.isNegative ? theme.colors.statusDanger : theme.colors.accent;
        const widthPercent = `${Math.max(bar.ratio === 0 ? 0 : 2, Math.round(bar.ratio * 100))}%` as const;
        return (
          <Pressable
            key={`${bar.label}-${bar.index}`}
            accessibilityRole="button"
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
                {bar.delta ? (
                  <Text style={{ color: resolveDeltaColor(bar.delta, theme, bar.deltaTone) }}>
                    {` (${bar.delta})`}
                  </Text>
                ) : null}
              </Text>
            </View>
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
            {selected ? (
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontXs }}>
                Share of absolute total: {bar.sharePercent}%{bar.group ? ` • Group: ${bar.group}` : ""}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontXs, marginTop: 2 }}>
        Range: {formatNumber(layout.min, spec.unit)} to {formatNumber(layout.max, spec.unit)}
        {hasNegative ? " • Bars show magnitude (+ / −)" : ""}
        {spec.yLabel ? ` • ${spec.yLabel}` : ""}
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

  let selectedDetail: { seriesName: string; label: string; x: number; y: number } | undefined;
  if (selectedKey) {
    for (const [sIdx, s] of plot.series.entries()) {
      for (const p of s.points) {
        if (`${sIdx}::${p.index}` === selectedKey) {
          selectedDetail = { seriesName: s.name, label: p.label, x: p.xValue, y: p.yValue };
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
                  backgroundColor: resolveSeriesColor(s.color, theme),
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
          const color = resolveSeriesColor(s.color, theme);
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

              {s.endPoint && s.endLabel ? (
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
        </Text>
      ) : null}
    </View>
  );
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
          selectedIndex={selectedKey !== null ? Number(selectedKey) : null}
          onSelect={(idx) => setSelectedKey(idx === null ? null : String(idx))}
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
