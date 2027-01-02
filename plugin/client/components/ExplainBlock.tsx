import type { PluginCodeBlockRenderInput } from "@getpaseo/plugin/client";
import { useMemo } from "react";
import { Platform, ScrollView, Text, View } from "react-native";
import { parseExplainBlock } from "../lib/explain-model.ts";
import { resolveFlowNodeEmphasis } from "../lib/flow-model.ts";
import { formatMathExpression, hasCombiningDiacritic } from "../lib/math-format.ts";
import { resolveChromeAccent } from "../lib/theme-colors.ts";
import { BlockFrame } from "./BlockFrame.tsx";
import { MONO_FONT, clampFontSize } from "./typography.ts";

function resolveMathFontFamily(formatted: string): string | undefined {
  // Android's default monospace font often drops combining marks (e.g. θ̂, μ̄, x̂, p̂, x̄).
  if (Platform.OS === "android" && hasCombiningDiacritic(formatted)) {
    return undefined;
  }
  return MONO_FONT;
}

export function ExplainBlock({ input }: { input: PluginCodeBlockRenderInput }) {
  const parsed = useMemo(
    () => (input.closed ? parseExplainBlock(input.code) : null),
    [input.code, input.closed],
  );

  if (!input.closed || !parsed) {
    return (
      <BlockFrame
        badge="EXPLAIN"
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
        badge="EXPLAIN"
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
  const fontBase = theme.fontSize?.base ?? 14;
  const accentText = resolveChromeAccent(theme, "text", theme.colors.surface0).accent;
  const accentGraphic = resolveChromeAccent(theme, "graphic", theme.colors.surface2).accent;
  const fontCodeXs = clampFontSize((theme.fontSize?.code ?? 12) - 1);
  const flow = spec.flow;
  const verticalFlow = layout.compact;

  const flowNodes = flow?.map((node, idx) => {
    const emphasis = resolveFlowNodeEmphasis(node, idx, flow.length);
    const highlighted = emphasis !== "neutral";
    return (
      <View
        key={`flow-${idx}`}
        style={{
          flexDirection: verticalFlow ? "column" : "row",
          alignItems: verticalFlow ? "stretch" : "center",
        }}
      >
        <View
          style={{
            minWidth: verticalFlow ? undefined : 92,
            maxWidth: verticalFlow ? "100%" : 180,
            flexShrink: 1,
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderRadius: 8,
            backgroundColor: highlighted ? theme.colors.surface2 : theme.colors.surface1,
            borderWidth: 1,
            borderColor: highlighted ? accentGraphic : theme.colors.border,
            alignItems: verticalFlow ? "flex-start" : "center",
          }}
        >
          <Text
            style={{
              color: theme.colors.foreground,
              fontSize: fontSm,
              fontWeight: "600",
              textAlign: verticalFlow ? "left" : "center",
            }}
          >
            {node.label}
          </Text>
          {node.detail ? (
            <Text
              style={{
                color: theme.colors.foregroundMuted,
                fontSize: fontCodeXs,
                marginTop: 2,
                textAlign: verticalFlow ? "left" : "center",
              }}
            >
              {node.detail}
            </Text>
          ) : null}
        </View>
        {idx < flow.length - 1 ? (
          verticalFlow ? (
            <View pointerEvents="none" style={{ alignItems: "center", paddingVertical: 3 }}>
              <View
                style={{
                  width: 2,
                  height: 12,
                  backgroundColor: theme.colors.foregroundMuted,
                }}
              />
              <View
                style={{
                  width: 0,
                  height: 0,
                  borderLeftWidth: 5,
                  borderRightWidth: 5,
                  borderTopWidth: 7,
                  borderLeftColor: "transparent",
                  borderRightColor: "transparent",
                  borderTopColor: theme.colors.foregroundMuted,
                  marginTop: -1,
                }}
              />
            </View>
          ) : (
            <View
              pointerEvents="none"
              style={{
                flexDirection: "row",
                alignItems: "center",
                width: 30,
                paddingHorizontal: 3,
                justifyContent: "center",
              }}
            >
              <View
                style={{
                  height: 2,
                  flex: 1,
                  backgroundColor: theme.colors.foregroundMuted,
                }}
              />
              <View
                style={{
                  width: 0,
                  height: 0,
                  borderTopWidth: 5,
                  borderBottomWidth: 5,
                  borderLeftWidth: 7,
                  borderTopColor: "transparent",
                  borderBottomColor: "transparent",
                  borderLeftColor: theme.colors.foregroundMuted,
                  marginLeft: -1,
                }}
              />
            </View>
          )
        ) : null}
      </View>
    );
  });

  return (
    <BlockFrame
      badge="EXPLAIN"
      variant="editorial"
      title={spec.title}
      rawCode={input.code}
      closed={true}
      phase={input.phase}
      theme={theme}
      compact={layout.compact}
    >
      <View style={{ gap: 10 }}>
        <Text style={{ color: theme.colors.foreground, fontSize: fontBase, lineHeight: fontBase * 1.45 }}>
          {spec.summary}
        </Text>

        {spec.intuition ? (
          <View
            style={{
              padding: 10,
              borderRadius: 6,
              backgroundColor: theme.colors.surface0,
              borderLeftWidth: 3,
              borderLeftColor: resolveChromeAccent(theme, "graphic", theme.colors.surface0).accent,
            }}
          >
            <Text style={{ color: accentText, fontSize: fontXs, fontWeight: "600", marginBottom: 2 }}>
              INTUITION
            </Text>
            <Text style={{ color: theme.colors.foreground, fontSize: fontSm }}>
              {spec.intuition}
            </Text>
          </View>
        ) : null}

        {spec.formula
          ? (() => {
              const formattedFormula = formatMathExpression(spec.formula.expression);
              return (
                <View
                  style={{
                    padding: 10,
                    borderRadius: 6,
                    backgroundColor: theme.colors.surface0,
                    borderWidth: 1,
                    borderColor: theme.colors.border,
                    gap: 6,
                  }}
                >
                  <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontXs, fontWeight: "600" }}>
                    FORMULA
                  </Text>
                  <Text
                    selectable
                    style={{
                      color: theme.colors.foreground,
                      fontSize: fontBase,
                      lineHeight: Math.round(fontBase * 1.5),
                      fontFamily: resolveMathFontFamily(formattedFormula),
                      fontWeight: "600",
                    }}
                  >
                    {formattedFormula}
                  </Text>
                  {spec.formula.legend && spec.formula.legend.length > 0 ? (
                    <View style={{ gap: 2, marginTop: 2 }}>
                      {spec.formula.legend.map((entry, idx) => {
                        const formattedSymbol = formatMathExpression(entry.symbol);
                        return (
                          <Text
                            key={`legend-${idx}`}
                            style={{
                              color: theme.colors.foreground,
                              fontSize: fontSm,
                              lineHeight: Math.round(fontSm * 1.5),
                            }}
                          >
                            <Text
                              style={{
                                color: accentText,
                                fontFamily: resolveMathFontFamily(formattedSymbol),
                                fontWeight: "600",
                              }}
                            >
                              {formattedSymbol}
                            </Text>
                            <Text style={{ color: theme.colors.foregroundMuted }}> — {entry.meaning}</Text>
                          </Text>
                        );
                      })}
                    </View>
                  ) : null}
                </View>
              );
            })()
          : null}

        {flowNodes && flowNodes.length > 0 ? (
          <View style={{ gap: 6 }}>
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontXs, fontWeight: "600" }}>
              FLOW
            </Text>
            {verticalFlow ? (
              <View style={{ flexDirection: "column", alignItems: "stretch" }}>{flowNodes}</View>
            ) : (
              <ScrollView
                horizontal
                nestedScrollEnabled
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  minWidth: "100%",
                  paddingVertical: 2,
                }}
              >
                {flowNodes}
              </ScrollView>
            )}
          </View>
        ) : null}

        {spec.takeaways && spec.takeaways.length > 0 ? (
          <View style={{ gap: 3 }}>
            <Text style={{ color: theme.colors.statusSuccess, fontSize: fontXs, fontWeight: "600" }}>
              KEY TAKEAWAYS
            </Text>
            {spec.takeaways.map((item, idx) => (
              <Text key={`take-${idx}`} style={{ color: theme.colors.foreground, fontSize: fontSm }}>
                • {item}
              </Text>
            ))}
          </View>
        ) : null}

        {spec.pitfalls && spec.pitfalls.length > 0 ? (
          <View style={{ gap: 3 }}>
            <Text style={{ color: theme.colors.statusWarning, fontSize: fontXs, fontWeight: "600" }}>
              COMMON PITFALLS
            </Text>
            {spec.pitfalls.map((item, idx) => (
              <Text key={`pit-${idx}`} style={{ color: theme.colors.foreground, fontSize: fontSm }}>
                • {item}
              </Text>
            ))}
          </View>
        ) : null}
      </View>
    </BlockFrame>
  );
}
