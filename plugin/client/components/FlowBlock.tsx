import type { PluginCodeBlockRenderInput } from "@getpaseo/plugin/client";
import { useMemo } from "react";
import { ScrollView, Text, View } from "react-native";
import type { FlowEmphasis } from "../../shared/flow.ts";
import { parseFlowBlock, resolveFlowNodeEmphasis } from "../lib/flow-model.ts";
import { resolveChromeAccent } from "../lib/theme-colors.ts";
import { BlockFrame } from "./BlockFrame.tsx";
import { clampFontSize } from "./typography.ts";

function resolveBorderColor(
  emphasis: FlowEmphasis,
  theme: PluginCodeBlockRenderInput["theme"],
): string {
  switch (emphasis) {
    case "accent":
      return resolveChromeAccent(theme, "graphic", theme.colors.surface2).accent;
    case "success":
      return theme.colors.statusSuccess;
    case "warning":
      return theme.colors.statusWarning;
    case "danger":
      return theme.colors.statusDanger;
    case "neutral":
      return theme.colors.border;
  }
}

export function FlowBlock({ input }: { input: PluginCodeBlockRenderInput }) {
  const parsed = useMemo(
    () => (input.closed ? parseFlowBlock(input.code) : null),
    [input.code, input.closed],
  );

  if (!input.closed || !parsed) {
    return (
      <BlockFrame
        badge="FLOW"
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
        badge="FLOW"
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
  const vertical = layout.compact || spec.direction === "vertical";
  const fontSm = theme.fontSize?.sm ?? 12;
  const fontXs = clampFontSize(fontSm - 1);
  const total = spec.nodes.length;

  const nodesContent = spec.nodes.map((node, idx) => {
    const emphasis = resolveFlowNodeEmphasis(node, idx, total);
    const borderColor = resolveBorderColor(emphasis, theme);
    const highlighted = emphasis !== "neutral";

    return (
      <View
        key={`${node.label}-${idx}`}
        style={{
          flexDirection: vertical ? "column" : "row",
          alignItems: vertical ? "stretch" : "center",
        }}
      >
        <View
          style={{
            minWidth: vertical ? undefined : 92,
            maxWidth: vertical ? "100%" : 180,
            flexShrink: 1,
            paddingHorizontal: 14,
            paddingVertical: 10,
            borderRadius: 8,
            borderWidth: 1,
            borderColor,
            backgroundColor: highlighted ? theme.colors.surface2 : theme.colors.surface1,
            alignItems: vertical ? "flex-start" : "center",
          }}
        >
          <Text
            style={{
              color: theme.colors.foreground,
              fontSize: fontSm,
              fontWeight: "600",
              textAlign: vertical ? "left" : "center",
            }}
          >
            {node.label}
          </Text>
          {node.detail ? (
            <Text
              style={{
                color: theme.colors.foregroundMuted,
                fontSize: fontXs,
                marginTop: 2,
                textAlign: vertical ? "left" : "center",
              }}
            >
              {node.detail}
            </Text>
          ) : null}
        </View>

        {idx < total - 1 ? (
          vertical ? (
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
      badge="FLOW"
      variant="editorial"
      title={spec.title}
      rawCode={input.code}
      closed={true}
      phase={input.phase}
      theme={theme}
      compact={layout.compact}
    >
      <View style={{ gap: 6 }}>
        {vertical ? (
          <View style={{ flexDirection: "column", alignItems: "stretch", paddingVertical: 4 }}>
            {nodesContent}
          </View>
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
              paddingVertical: 4,
            }}
          >
            {nodesContent}
          </ScrollView>
        )}

        {spec.caption ? (
          <Text
            style={{
              color: theme.colors.foregroundMuted,
              fontSize: fontSm,
              textAlign: vertical ? "left" : "center",
            }}
          >
            {spec.caption}
          </Text>
        ) : null}
      </View>
    </BlockFrame>
  );
}
