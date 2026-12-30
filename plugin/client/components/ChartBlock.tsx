import type { PluginCodeBlockRenderInput } from "@getpaseo/plugin/client";
import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { ChartSpec, DeltaTone } from "../../shared/chart.ts";
import {
  computeBarLayout,
  computeScatterPoints,
  formatNumber,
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

  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {spec.data.map((datum, idx) => (
        <View
          key={`${datum.label}-${idx}`}
          style={{
            flexGrow: 1,
            minWidth: compact ? 110 : 140,
            padding: 10,
            borderRadius: 8,
            backgroundColor: theme.colors.surface0,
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
    <View style={{ gap: 8 }}>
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
                {bar.delta ? ` (${bar.delta})` : ""}
              </Text>
            </View>
            <View
              style={{
                height: 10,
                borderRadius: 5,
                backgroundColor: theme.colors.surface0,
                borderWidth: 1,
                borderColor: theme.colors.border,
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

function CoordinateView({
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
  const [plotWidth, setPlotWidth] = useState(compact ? 260 : 460);
  const plotHeight = compact ? 150 : 190;
  const padding = 18;
  const fontSm = theme.fontSize?.sm ?? 12;
  const fontXs = clampFontSize(fontSm - 1);

  const geometry = useMemo(
    () => computeScatterPoints(spec, plotWidth, plotHeight, padding),
    [spec, plotWidth, plotHeight],
  );

  const selectedPoint = selectedIndex !== null ? geometry.points[selectedIndex] : undefined;

  return (
    <View style={{ gap: 8 }}>
      <View
        onLayout={(event) => {
          const measured = Math.floor(event.nativeEvent.layout.width - 2);
          if (measured > 80 && Math.abs(measured - plotWidth) > 4) {
            setPlotWidth(measured);
          }
        }}
        style={{
          height: plotHeight,
          width: "100%",
          backgroundColor: theme.colors.surface0,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: theme.colors.border,
          overflow: "hidden",
        }}
      >
        {[0.25, 0.5, 0.75].map((fraction) => (
          <View
            key={`grid-${fraction}`}
            style={{
              position: "absolute",
              left: padding,
              right: padding,
              top: padding + fraction * (plotHeight - padding * 2),
              height: 1,
              backgroundColor: theme.colors.border,
              opacity: 0.45,
            }}
          />
        ))}

        {geometry.segments.map((seg, idx) => {
          const midX = (seg.x1 + seg.x2) / 2;
          const midY = (seg.y1 + seg.y2) / 2;
          return (
            <View
              key={`seg-${idx}`}
              style={{
                position: "absolute",
                left: midX - seg.length / 2,
                top: midY - 1,
                width: seg.length,
                height: 2,
                backgroundColor: theme.colors.accent,
                opacity: 0.8,
                transform: [{ rotate: `${seg.angleDeg}deg` }],
              }}
            />
          );
        })}

        {geometry.points.map((point) => {
          const selected = selectedIndex === point.index;
          const dotSize = selected ? 12 : 8;
          return (
            <Pressable
              key={`pt-${point.index}`}
              accessibilityRole="button"
              accessibilityLabel={`${point.datum.label}: ${point.yValue}`}
              hitSlop={16}
              onPress={() => onSelect(selected ? null : point.index)}
              style={{
                position: "absolute",
                left: point.px - dotSize / 2,
                top: point.py - dotSize / 2,
                width: dotSize,
                height: dotSize,
                borderRadius: dotSize / 2,
                backgroundColor: selected ? theme.colors.statusWarning : theme.colors.accent,
                borderWidth: 1,
                borderColor: theme.colors.surface0,
              }}
            />
          );
        })}
      </View>

      <View style={{ flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: 6 }}>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontXs }}>
          {spec.xLabel ? `${spec.xLabel}: ` : "x: "}
          {formatNumber(geometry.xMin)}–{formatNumber(geometry.xMax)}
        </Text>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontXs }}>
          {spec.yLabel ? `${spec.yLabel}: ` : "y: "}
          {formatNumber(geometry.yMin, spec.unit)}–{formatNumber(geometry.yMax, spec.unit)}
        </Text>
      </View>

      {selectedPoint ? (
        <View
          style={{
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: 6,
            backgroundColor: theme.colors.surface2,
          }}
        >
          <Text style={{ color: theme.colors.foreground, fontSize: fontSm }}>
            {selectedPoint.datum.label}: ({formatNumber(selectedPoint.xValue)},{" "}
            {formatNumber(selectedPoint.yValue, selectedPoint.datum.unit ?? spec.unit)})
            {selectedPoint.datum.group ? ` • ${selectedPoint.datum.group}` : ""}
          </Text>
        </View>
      ) : (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontXs }}>
          Tap any point to inspect its exact value.
        </Text>
      )}
    </View>
  );
}

export function ChartBlock({ input }: { input: PluginCodeBlockRenderInput }) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  useEffect(() => {
    setSelectedIndex(null);
  }, [input.code]);

  const parsed = useMemo(
    () => (input.closed ? parseChartBlock(input.code) : null),
    [input.code, input.closed],
  );

  if (!input.closed || !parsed) {
    return (
      <BlockFrame
        badge="CHART"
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
          selectedIndex={selectedIndex}
          onSelect={setSelectedIndex}
        />
      ) : (
        <CoordinateView
          spec={spec}
          theme={input.theme}
          compact={input.layout.compact}
          selectedIndex={selectedIndex}
          onSelect={setSelectedIndex}
        />
      )}
      {spec.caption ? (
        <Text
          style={{
            color: input.theme.colors.foregroundMuted,
            fontSize: fontSm,
            marginTop: 8,
            fontStyle: "italic",
          }}
        >
          {spec.caption}
        </Text>
      ) : null}
    </BlockFrame>
  );
}
