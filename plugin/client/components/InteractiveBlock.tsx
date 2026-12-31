import type { PluginCodeBlockRenderInput } from "@getpaseo/plugin/client";
import { useMemo, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  type GestureResponderEvent,
} from "react-native";
import type { SeriesColor } from "../../shared/chart.ts";
import type {
  InteractiveParam,
  InteractiveSpec,
  ThresholdTone,
} from "../../shared/interactive.ts";
import { formatNumber, normalizeAxis } from "../lib/chart-math.ts";
import {
  compileInteractivePlot,
  computeInteractivePlot,
  computeInteractiveState,
  getDefaultParamValues,
  paramValueToRatio,
  parseInteractiveBlock,
  ratioToParamValue,
  resolveParamStep,
  snapParamValue,
} from "../lib/interactive-engine.ts";
import { hasCombiningDiacritic } from "../lib/math-format.ts";
import { BlockFrame } from "./BlockFrame.tsx";
import { MONO_FONT, clampFontSize } from "./typography.ts";

const THUMB_SIZE = 18;
const TRACK_HEIGHT = 6;

function resolveColor(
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

function resolveThresholdColor(
  tone: ThresholdTone,
  theme: PluginCodeBlockRenderInput["theme"],
): string {
  switch (tone) {
    case "accent":
      return theme.colors.accent;
    case "success":
      return theme.colors.statusSuccess;
    case "warning":
      return theme.colors.statusWarning;
    case "danger":
      return theme.colors.statusDanger;
    case "neutral":
      return theme.colors.foregroundMuted;
  }
}

function InteractivePlotView({
  spec,
  values,
  theme,
  compact,
}: {
  spec: InteractiveSpec;
  values: Readonly<Record<string, number>>;
  theme: PluginCodeBlockRenderInput["theme"];
  compact: boolean;
}) {
  const [plotWidth, setPlotWidth] = useState(compact ? 290 : 520);
  const plotHeight = compact ? 170 : 210;
  const plotSpec = spec.plot;
  const compiledPlot = useMemo(() => compileInteractivePlot(spec), [spec]);
  const plot = useMemo(
    () => computeInteractivePlot(spec, values, plotWidth, plotHeight, undefined, compiledPlot),
    [spec, values, plotWidth, plotHeight, compiledPlot],
  );

  if (!plotSpec) return null;

  const fontSm = theme.fontSize?.sm ?? 12;
  const fontXs = clampFontSize(fontSm - 1);
  const { padding } = plot;
  const innerWidth = Math.max(1, plotWidth - padding.left - padding.right);
  const innerHeight = Math.max(1, plotHeight - padding.top - padding.bottom);
  const visibleXTicks = (() => {
    const minSpacing = 44;
    const kept: number[] = [];
    let lastPx = -Infinity;
    for (let i = 0; i < plot.xTicks.length; i += 1) {
      const tick = plot.xTicks[i];
      if (tick === undefined) continue;
      const px = normalizeAxis(tick, plot.xMin, plot.xMax) * innerWidth;
      const isLast = i === plot.xTicks.length - 1;
      if (isLast && kept.length > 0 && px - lastPx < minSpacing) {
        if (kept.length > 1) kept.pop();
        kept.push(tick);
        lastPx = px;
      } else if (px - lastPx >= minSpacing) {
        kept.push(tick);
        lastPx = px;
      }
    }
    return kept;
  })();
  const markerText =
    plot.marker && plot.marker.points.length > 0
      ? `${plotSpec.xVar ?? "x"} = ${plot.marker.formattedX} → ${plot.marker.points.map((p) => `${p.name}: ${p.formattedY}`).join(" · ")}`
      : null;

  return (
    <View style={{ gap: 6 }}>
      {plot.curves.length > 1 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
          {plot.curves.map((curve, idx) => (
            <View
              key={`icurve-legend-${idx}-${curve.name}`}
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <View
                style={{
                  width: 12,
                  height: 2,
                  borderRadius: 1,
                  backgroundColor: resolveColor(curve.color, theme),
                }}
              />
              <Text style={{ color: theme.colors.foreground, fontSize: fontSm }}>{curve.name}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {plotSpec.yLabel ? (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontXs }}>
          {plotSpec.yLabel}
        </Text>
      ) : null}

      <View
        accessibilityLabel={plotSpec.yLabel ? `Interactive curve plot: ${plotSpec.yLabel}` : "Interactive curve plot"}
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
            <View
              key={`iytick-${tIdx}-${tick}`}
              pointerEvents="none"
              style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }}
            >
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

        <View
          pointerEvents="none"
          style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, overflow: "hidden" }}
        >
          {plot.curves.map((curve, cIdx) => {
            const color = resolveColor(curve.color, theme);
            return (
              <View
                key={`icurve-${cIdx}-${curve.name}`}
                style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }}
              >
                {curve.segments.map((seg, sIdx) => {
                  const midX = (seg.x1 + seg.x2) / 2;
                  const midY = (seg.y1 + seg.y2) / 2;
                  return (
                    <View
                      key={`iseg-${sIdx}`}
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
              </View>
            );
          })}

          {plot.marker ? (
            <View style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }}>
              <View
                style={{
                  position: "absolute",
                  left: plot.marker.px - 0.5,
                  top: padding.top,
                  height: innerHeight,
                  width: 1,
                  backgroundColor: theme.colors.foregroundMuted,
                  opacity: 0.7,
                }}
              />
              {plot.marker.points.map((pt, pIdx) => (
                <View
                  key={`imarker-pt-${pIdx}-${pt.name}`}
                  style={{
                    position: "absolute",
                    left: plot.marker!.px - 4,
                    top: pt.py - 4,
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: resolveColor(pt.color, theme),
                    borderWidth: 1.5,
                    borderColor: theme.colors.surface0,
                  }}
                />
              ))}
            </View>
          ) : null}
        </View>

        {!plot.hasFinitePoints ? (
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              left: padding.left,
              right: padding.right,
              top: padding.top,
              height: innerHeight,
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontSm, fontStyle: "italic" }}>
              No finite points in current range
            </Text>
          </View>
        ) : null}

        {visibleXTicks.map((tick, tIdx) => {
          const norm = normalizeAxis(tick, plot.xMin, plot.xMax);
          const left = padding.left + norm * innerWidth;
          return (
            <Text
              key={`ixtick-${tIdx}-${tick}`}
              numberOfLines={1}
              style={{
                position: "absolute",
                left: Math.max(0, Math.min(plotWidth - 44, left - 22)),
                width: 44,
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

      {plotSpec.xLabel || markerText ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          {markerText ? (
            <Text
              style={{
                color: theme.colors.foregroundMuted,
                fontSize: fontXs,
                fontFamily: resolveMathFontFamily(markerText),
                flexShrink: 1,
              }}
            >
              {markerText}
            </Text>
          ) : (
            <View />
          )}
          {plotSpec.xLabel ? (
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontXs }}>
              {plotSpec.xLabel}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function resolveMathFontFamily(formatted: string): string | undefined {
  // Android's default monospace font often drops combining marks (e.g. θ̂, μ̄, x̂, p̂, x̄).
  if (Platform.OS === "android" && hasCombiningDiacritic(formatted)) {
    return undefined;
  }
  return MONO_FONT;
}

function ParamSlider({
  param,
  value,
  theme,
  onChange,
}: {
  param: InteractiveParam;
  value: number;
  theme: PluginCodeBlockRenderInput["theme"];
  onChange: (next: number) => void;
}) {
  const [trackWidth, setTrackWidth] = useState(0);
  const fontSm = theme.fontSize?.sm ?? 12;
  const fontXs = clampFontSize(fontSm - 1);
  const step = resolveParamStep(param);
  const ratio = paramValueToRatio(value, param);
  const atMin = value <= param.min;
  const atMax = value >= param.max;
  const thumbLeft =
    trackWidth > 0
      ? Math.min(Math.max(0, trackWidth - THUMB_SIZE), Math.max(0, ratio * trackWidth - THUMB_SIZE / 2))
      : 0;

  function handleTrackPress(e: GestureResponderEvent) {
    if (trackWidth <= 0) return;
    const native = e.nativeEvent as { locationX?: number; offsetX?: number };
    const rawX = native.locationX ?? native.offsetX;
    if (typeof rawX !== "number" || !Number.isFinite(rawX)) return;
    onChange(ratioToParamValue(rawX / trackWidth, param));
  }

  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <Text
          numberOfLines={2}
          style={{ color: theme.colors.foreground, fontSize: fontSm, fontWeight: "600", flexShrink: 1 }}
        >
          {param.label}
        </Text>
        <Text
          style={{
            color: theme.colors.accent,
            fontSize: fontSm,
            fontWeight: "600",
            fontFamily: MONO_FONT,
          }}
        >
          {formatNumber(value, param.unit)}
        </Text>
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Decrease ${param.label}`}
          accessibilityState={{ disabled: atMin }}
          disabled={atMin}
          hitSlop={8}
          onPress={() => onChange(snapParamValue(value - step, param))}
          style={{
            width: 28,
            height: 28,
            borderRadius: 6,
            borderWidth: 1,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface1,
            justifyContent: "center",
            alignItems: "center",
            opacity: atMin ? 0.4 : 1,
          }}
        >
          <Text style={{ color: theme.colors.foreground, fontSize: fontSm, fontWeight: "600" }}>−</Text>
        </Pressable>

        <Pressable
          accessibilityRole="adjustable"
          accessibilityLabel={param.label}
          accessibilityValue={{
            min: param.min,
            max: param.max,
            now: value,
            text: formatNumber(value, param.unit),
          }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) => {
            if (e.nativeEvent.actionName === "increment") {
              onChange(snapParamValue(value + step, param));
            } else if (e.nativeEvent.actionName === "decrement") {
              onChange(snapParamValue(value - step, param));
            }
          }}
          hitSlop={{ top: 8, bottom: 8 }}
          onPress={handleTrackPress}
          onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
          style={{
            flex: 1,
            height: 28,
            justifyContent: "center",
          }}
        >
          <View
            pointerEvents="none"
            style={{
              width: "100%",
              height: TRACK_HEIGHT,
              borderRadius: TRACK_HEIGHT / 2,
              backgroundColor: theme.colors.surface2,
              overflow: "hidden",
            }}
          >
            <View
              style={{
                width: `${Math.round(ratio * 1000) / 10}%`,
                height: "100%",
                backgroundColor: theme.colors.accent,
              }}
            />
          </View>
          {trackWidth > 0 ? (
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                left: thumbLeft,
                width: THUMB_SIZE,
                height: THUMB_SIZE,
                borderRadius: THUMB_SIZE / 2,
                backgroundColor: theme.colors.surface0,
                borderWidth: 2,
                borderColor: theme.colors.accent,
              }}
            />
          ) : null}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Increase ${param.label}`}
          accessibilityState={{ disabled: atMax }}
          disabled={atMax}
          hitSlop={8}
          onPress={() => onChange(snapParamValue(value + step, param))}
          style={{
            width: 28,
            height: 28,
            borderRadius: 6,
            borderWidth: 1,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface1,
            justifyContent: "center",
            alignItems: "center",
            opacity: atMax ? 0.4 : 1,
          }}
        >
          <Text style={{ color: theme.colors.foreground, fontSize: fontSm, fontWeight: "600" }}>+</Text>
        </Pressable>
      </View>

      <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 36 }}>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontXs }}>
          {formatNumber(param.min, param.unit)}
        </Text>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontXs }}>
          {formatNumber(param.max, param.unit)}
        </Text>
      </View>
    </View>
  );
}

function InteractiveContent({
  spec,
  theme,
  compact,
}: {
  spec: InteractiveSpec;
  theme: PluginCodeBlockRenderInput["theme"];
  compact: boolean;
}) {
  const defaults = useMemo(() => getDefaultParamValues(spec), [spec]);
  const [values, setValues] = useState<Record<string, number>>(defaults);

  const computed = useMemo(() => computeInteractiveState(spec, values), [spec, values]);

  const fontSm = theme.fontSize?.sm ?? 12;
  const fontXs = clampFontSize(fontSm - 1);
  const fontBase = theme.fontSize?.base ?? 14;

  const hasNegativeBar = computed.bars.some((b) => b.isNegative);
  const isModified = spec.params.some(
    (p) => (Object.hasOwn(values, p.name) ? values[p.name] : p.default) !== p.default,
  );

  return (
    <View style={{ gap: 12 }}>
      {spec.plot ? (
        <InteractivePlotView spec={spec} values={values} theme={theme} compact={compact} />
      ) : null}

      {computed.bars.length > 0 ? (
        <View style={{ gap: 8 }}>
          {computed.bars.map((bar, idx) => {
            const halfWidthPct = bar.ratio === 0 ? 0 : Math.max(1, Math.round(bar.ratio * 500) / 10);
            const fullWidthPct = bar.ratio === 0 ? 0 : Math.max(2, Math.round(bar.ratio * 1000) / 10);
            return (
              <View key={`ibar-${idx}-${bar.label}`} style={{ gap: 4 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                  <Text
                    numberOfLines={1}
                    style={{ color: theme.colors.foreground, fontSize: fontSm, fontWeight: "600", flexShrink: 1 }}
                  >
                    {bar.label}
                  </Text>
                  <Text
                    style={{
                      color: bar.value === null ? theme.colors.statusWarning : theme.colors.foreground,
                      fontSize: fontSm,
                      fontWeight: "600",
                      fontFamily: MONO_FONT,
                    }}
                  >
                    {bar.formattedValue}
                  </Text>
                </View>
                <View
                  style={{
                    width: "100%",
                    height: 14,
                    borderRadius: 7,
                    backgroundColor: theme.colors.surface2,
                    overflow: "hidden",
                  }}
                >
                  {hasNegativeBar ? (
                    <>
                      <View
                        style={{
                          position: "absolute",
                          top: 0,
                          bottom: 0,
                          ...(bar.isNegative
                            ? { right: "50%", borderTopLeftRadius: 7, borderBottomLeftRadius: 7 }
                            : { left: "50%", borderTopRightRadius: 7, borderBottomRightRadius: 7 }),
                          width: `${halfWidthPct}%`,
                          backgroundColor: resolveColor(bar.color, theme),
                        }}
                      />
                      <View
                        pointerEvents="none"
                        style={{
                          position: "absolute",
                          top: 0,
                          bottom: 0,
                          left: "50%",
                          width: 1,
                          backgroundColor: theme.colors.border,
                        }}
                      />
                    </>
                  ) : (
                    <View
                      style={{
                        width: `${fullWidthPct}%`,
                        height: "100%",
                        borderRadius: 7,
                        backgroundColor: resolveColor(bar.color, theme),
                      }}
                    />
                  )}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

      <View style={{ gap: 10 }}>
        {spec.params.map((param) => (
          <ParamSlider
            key={param.name}
            param={param}
            value={values[param.name] ?? param.default}
            theme={theme}
            onChange={(next) => setValues((prev) => ({ ...prev, [param.name]: next }))}
          />
        ))}
      </View>

      {(spec.presets && spec.presets.length > 0) || isModified ? (
        <ScrollView
          horizontal
          nestedScrollEnabled
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ flexDirection: "row", alignItems: "center", gap: 6 }}
        >
          {spec.presets?.map((preset, idx) => {
            const selected = Object.entries(preset.values).every(
              ([k, v]) => Object.hasOwn(values, k) && values[k] === v,
            );
            return (
              <Pressable
                key={`preset-${idx}-${preset.label}`}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                hitSlop={{ top: 8, bottom: 8 }}
                onPress={() =>
                  setValues((prev) => ({
                    ...prev,
                    ...preset.values,
                  }))
                }
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: selected ? theme.colors.accent : theme.colors.border,
                  backgroundColor: selected ? theme.colors.surface2 : theme.colors.surface1,
                }}
              >
                <Text
                  style={{
                    color: selected ? theme.colors.accent : theme.colors.foregroundMuted,
                    fontSize: fontXs,
                    fontWeight: "600",
                  }}
                >
                  {preset.label}
                </Text>
              </Pressable>
            );
          })}
          {isModified ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Reset parameters to defaults"
              hitSlop={{ top: 8, bottom: 8 }}
              onPress={() => setValues(defaults)}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.surface1,
              }}
            >
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontXs, fontWeight: "600" }}>
                Reset
              </Text>
            </Pressable>
          ) : null}
        </ScrollView>
      ) : null}

      <View
        style={{
          padding: 10,
          borderRadius: 8,
          backgroundColor: theme.colors.surface0,
          borderWidth: 1,
          borderColor: theme.colors.border,
          gap: 8,
        }}
      >
        {computed.outputs.map((output, idx) => {
          const isUndefined = output.value === null;
          const resultColor = isUndefined
            ? theme.colors.statusWarning
            : resolveColor(output.color, theme);
          const badgeColor = output.threshold
            ? resolveThresholdColor(output.threshold.tone, theme)
            : null;
          return (
            <View
              key={`iout-${idx}-${output.label}`}
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 8,
              }}
            >
              {output.formattedFormula ? (
                <Text
                  selectable
                  style={{
                    color: theme.colors.foreground,
                    fontSize: fontBase,
                    lineHeight: Math.round(fontBase * 1.5),
                    fontFamily: resolveMathFontFamily(output.formattedFormula),
                    fontWeight: "600",
                    flexShrink: 1,
                  }}
                >
                  {output.formattedFormula}
                  <Text style={{ color: theme.colors.foregroundMuted }}> = </Text>
                  <Text style={{ color: resultColor }}>{output.formattedValue}</Text>
                </Text>
              ) : (
                <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, flexShrink: 1 }}>
                  <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontSm, flexShrink: 1 }}>
                    {output.label}
                  </Text>
                  <Text
                    selectable
                    style={{
                      color: resultColor,
                      fontSize: fontBase,
                      fontWeight: "700",
                      fontFamily: MONO_FONT,
                    }}
                  >
                    {output.formattedValue}
                  </Text>
                </View>
              )}
              {output.threshold && badgeColor ? (
                <View
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 2,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: badgeColor,
                    backgroundColor: theme.colors.surface1,
                  }}
                >
                  <Text
                    style={{
                      color: badgeColor,
                      fontSize: fontXs,
                      fontWeight: "600",
                    }}
                  >
                    {output.threshold.label}
                  </Text>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>

      {spec.caption ? (
        <Text
          style={{
            color: theme.colors.foregroundMuted,
            fontSize: fontSm,
            fontStyle: "italic",
          }}
        >
          {spec.caption}
        </Text>
      ) : null}
    </View>
  );
}

export function InteractiveBlock({ input }: { input: PluginCodeBlockRenderInput }) {
  const parsed = useMemo(
    () => (input.closed ? parseInteractiveBlock(input.code) : null),
    [input.code, input.closed],
  );

  if (!input.closed || !parsed) {
    return (
      <BlockFrame
        badge="INTERACTIVE"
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
        badge="INTERACTIVE"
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
  return (
    <BlockFrame
      badge="INTERACTIVE"
      variant="editorial"
      title={spec.title}
      subtitle={spec.subtitle}
      rawCode={input.code}
      closed={true}
      phase={input.phase}
      theme={input.theme}
      compact={input.layout.compact}
    >
      <InteractiveContent key={input.code} spec={spec} theme={input.theme} compact={input.layout.compact} />
    </BlockFrame>
  );
}
