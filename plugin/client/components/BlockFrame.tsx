import type { PluginTheme } from "@getpaseo/plugin";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { MONO_FONT, clampFontSize } from "./typography.ts";

export interface BlockFrameProps {
  badge: string;
  title?: string;
  subtitle?: string;
  rawCode: string;
  closed: boolean;
  phase: "streaming" | "complete";
  parseError?: string;
  theme: PluginTheme;
  compact: boolean;
  children?: ReactNode;
}

export function BlockFrame({
  badge,
  title,
  subtitle,
  rawCode,
  closed,
  phase,
  parseError,
  theme,
  compact,
  children,
}: BlockFrameProps) {
  const [showSource, setShowSource] = useState(false);

  useEffect(() => {
    setShowSource(false);
  }, [rawCode]);

  const fontSm = theme.fontSize?.sm ?? 12;
  const fontXs = clampFontSize(fontSm - 1);
  const fontBase = theme.fontSize?.base ?? 14;
  const fontCode = clampFontSize(theme.fontSize?.code ?? 12);
  const pad = compact ? 10 : 14;

  const isStreaming = !closed && phase === "streaming";
  const effectiveError =
    parseError ??
    (!closed && phase === "complete"
      ? "Unclosed code fence — the message ended before the closing fence arrived."
      : undefined);

  const canShowVisual = closed && !effectiveError && children !== undefined;

  return (
    <View
      style={{
        marginVertical: 8,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: effectiveError ? theme.colors.statusDanger : theme.colors.border,
        backgroundColor: theme.colors.surface1,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          paddingHorizontal: pad,
          paddingVertical: compact ? 8 : 10,
          backgroundColor: theme.colors.surface2,
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.border,
        }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <View
              style={{
                paddingHorizontal: 6,
                paddingVertical: 2,
                borderRadius: 4,
                backgroundColor: theme.colors.surface0,
                borderWidth: 1,
                borderColor: theme.colors.border,
              }}
            >
              <Text
                style={{
                  color: theme.colors.accent,
                  fontSize: fontXs,
                  fontWeight: "600",
                  letterSpacing: 0.4,
                }}
              >
                {badge}
              </Text>
            </View>
            {title ? (
              <Text
                style={{
                  color: theme.colors.foreground,
                  fontSize: fontBase,
                  fontWeight: "600",
                  flexShrink: 1,
                }}
                numberOfLines={2}
              >
                {title}
              </Text>
            ) : null}
          </View>
          {subtitle ? (
            <Text
              style={{
                color: theme.colors.foregroundMuted,
                fontSize: fontSm,
                marginTop: 2,
              }}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        {canShowVisual ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={showSource ? "Show visual view" : "Show raw JSON source"}
            onPress={() => setShowSource((prev) => !prev)}
            style={{
              paddingHorizontal: 8,
              paddingVertical: 4,
              borderRadius: 6,
              borderWidth: 1,
              borderColor: theme.colors.border,
              backgroundColor: theme.colors.surface0,
            }}
          >
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontSm, fontWeight: "500" }}>
              {showSource ? "Visual" : "Source"}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {isStreaming ? (
        <View style={{ padding: pad }}>
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontSm }}>
            Streaming visual block...
          </Text>
        </View>
      ) : effectiveError ? (
        <View style={{ padding: pad, gap: 8 }}>
          <Text
            selectable
            style={{ color: theme.colors.statusDanger, fontSize: fontSm, fontWeight: "500" }}
          >
            {effectiveError}
          </Text>
          <ScrollView
            nestedScrollEnabled
            style={{
              maxHeight: 320,
              backgroundColor: theme.colors.surface0,
              borderRadius: 6,
            }}
          >
            <ScrollView horizontal nestedScrollEnabled contentContainerStyle={{ padding: 10 }}>
              <Text
                selectable
                style={{
                  color: theme.colors.foreground,
                  fontSize: fontCode,
                  fontFamily: MONO_FONT,
                }}
              >
                {rawCode}
              </Text>
            </ScrollView>
          </ScrollView>
        </View>
      ) : showSource ? (
        <ScrollView
          nestedScrollEnabled
          style={{ maxHeight: 320, backgroundColor: theme.colors.surface0 }}
        >
          <ScrollView horizontal nestedScrollEnabled contentContainerStyle={{ padding: pad }}>
            <Text
              selectable
              style={{
                color: theme.colors.foreground,
                fontSize: fontCode,
                fontFamily: MONO_FONT,
              }}
            >
              {rawCode}
            </Text>
          </ScrollView>
        </ScrollView>
      ) : (
        <View style={{ padding: pad }}>{children}</View>
      )}
    </View>
  );
}
