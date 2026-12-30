import type { PluginCodeBlockRenderInput } from "@getpaseo/plugin/client";
import { useMemo } from "react";
import { Text, View } from "react-native";
import { parseExplainBlock } from "../lib/explain-model.ts";
import { BlockFrame } from "./BlockFrame.tsx";
import { MONO_FONT, clampFontSize } from "./typography.ts";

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
  const fontCodeXs = clampFontSize((theme.fontSize?.code ?? 12) - 1);
  const flow = spec.flow;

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
              borderLeftColor: theme.colors.accent,
            }}
          >
            <Text style={{ color: theme.colors.accent, fontSize: fontXs, fontWeight: "600", marginBottom: 2 }}>
              INTUITION
            </Text>
            <Text style={{ color: theme.colors.foreground, fontSize: fontSm }}>
              {spec.intuition}
            </Text>
          </View>
        ) : null}

        {spec.formula ? (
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
                fontFamily: MONO_FONT,
                fontWeight: "600",
              }}
            >
              {spec.formula.expression}
            </Text>
            {spec.formula.legend && spec.formula.legend.length > 0 ? (
              <View style={{ gap: 2, marginTop: 2 }}>
                {spec.formula.legend.map((entry, idx) => (
                  <Text key={`legend-${idx}`} style={{ color: theme.colors.foreground, fontSize: fontSm }}>
                    <Text style={{ color: theme.colors.accent, fontFamily: MONO_FONT, fontWeight: "600" }}>
                      {entry.symbol}
                    </Text>
                    <Text style={{ color: theme.colors.foregroundMuted }}> — {entry.meaning}</Text>
                  </Text>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        {flow && flow.length > 0 ? (
          <View style={{ gap: 6 }}>
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontXs, fontWeight: "600" }}>
              FLOW
            </Text>
            <View
              style={{
                flexDirection: layout.compact ? "column" : "row",
                flexWrap: "wrap",
                alignItems: layout.compact ? "stretch" : "center",
                gap: 6,
              }}
            >
              {flow.map((node, idx) => (
                <View
                  key={`flow-${idx}`}
                  style={{
                    flexDirection: layout.compact ? "column" : "row",
                    alignItems: layout.compact ? "stretch" : "center",
                    gap: 6,
                  }}
                >
                  <View
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                      borderRadius: 6,
                      backgroundColor: theme.colors.surface0,
                      borderWidth: 1,
                      borderColor: theme.colors.border,
                    }}
                  >
                    <Text style={{ color: theme.colors.foreground, fontSize: fontSm, fontWeight: "600" }}>
                      {node.label}
                    </Text>
                    {node.detail ? (
                      <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontCodeXs, marginTop: 1 }}>
                        {node.detail}
                      </Text>
                    ) : null}
                  </View>
                  {idx < flow.length - 1 ? (
                    <Text
                      style={{
                        color: theme.colors.accent,
                        fontSize: fontBase,
                        fontWeight: "700",
                        textAlign: "center",
                      }}
                    >
                      {layout.compact ? "↓" : "→"}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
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
