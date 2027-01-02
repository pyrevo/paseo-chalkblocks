import type { PluginCodeBlockRenderInput } from "@getpaseo/plugin/client";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import {
  clampStepIndex,
  computeChangedVariableNames,
  parseTraceBlock,
} from "../lib/trace-engine.ts";
import { resolveChromeAccent } from "../lib/theme-colors.ts";
import { BlockFrame } from "./BlockFrame.tsx";
import { MONO_FONT, clampFontSize } from "./typography.ts";

export function TraceBlock({ input }: { input: PluginCodeBlockRenderInput }) {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    setStepIndex(0);
  }, [input.code]);

  const parsed = useMemo(
    () => (input.closed ? parseTraceBlock(input.code) : null),
    [input.code, input.closed],
  );

  if (!input.closed || !parsed) {
    return (
      <BlockFrame
        badge="TRACE"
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
        badge="TRACE"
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
  const safeIndex = clampStepIndex(stepIndex, spec.steps.length);
  const activeStep = spec.steps[safeIndex];
  if (!activeStep) return null;

  const changedNames = computeChangedVariableNames(spec.steps, safeIndex);
  const fontSm = theme.fontSize?.sm ?? 12;
  const fontXs = clampFontSize(fontSm - 1);
  const fontCode = clampFontSize(theme.fontSize?.code ?? 12);
  const stack = activeStep.stack;
  const chromeAccent = resolveChromeAccent(theme, "text", theme.colors.surface2);
  const chromeGraphic = resolveChromeAccent(theme, "graphic", theme.colors.surface2);

  return (
    <BlockFrame
      badge={spec.language ? `TRACE • ${spec.language.toUpperCase()}` : "TRACE"}
      title={spec.title}
      subtitle={`Step ${safeIndex + 1} of ${spec.steps.length} • Line ${activeStep.line}`}
      rawCode={input.code}
      closed={true}
      phase={input.phase}
      theme={theme}
      compact={layout.compact}
    >
      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <Pressable
            accessibilityRole="button"
            disabled={safeIndex === 0}
            onPress={() => setStepIndex((prev) => clampStepIndex(prev - 1, spec.steps.length))}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 6,
              borderWidth: 1,
              borderColor: theme.colors.border,
              backgroundColor: theme.colors.surface0,
              opacity: safeIndex === 0 ? 0.45 : 1,
            }}
          >
            <Text style={{ color: theme.colors.foreground, fontSize: fontSm, fontWeight: "500" }}>
              Prev
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            disabled={safeIndex >= spec.steps.length - 1}
            onPress={() => setStepIndex((prev) => clampStepIndex(prev + 1, spec.steps.length))}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 6,
              borderWidth: 1,
              borderColor: theme.colors.border,
              backgroundColor: theme.colors.surface0,
              opacity: safeIndex >= spec.steps.length - 1 ? 0.45 : 1,
            }}
          >
            <Text style={{ color: theme.colors.foreground, fontSize: fontSm, fontWeight: "500" }}>
              Next
            </Text>
          </Pressable>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4 }}>
            {spec.steps.map((_, idx) => {
              const active = idx === safeIndex;
              return (
                <Pressable
                  key={`step-${idx}`}
                  accessibilityRole="button"
                  onPress={() => setStepIndex(idx)}
                  style={{
                    minWidth: 26,
                    alignItems: "center",
                    paddingHorizontal: 6,
                    paddingVertical: 4,
                    borderRadius: 5,
                    backgroundColor: active ? chromeAccent.accent : theme.colors.surface0,
                    borderWidth: 1,
                    borderColor: active ? chromeAccent.accent : theme.colors.border,
                  }}
                >
                  <Text
                    style={{
                      color: active ? chromeAccent.accentForeground : theme.colors.foregroundMuted,
                      fontSize: fontXs,
                      fontWeight: "600",
                    }}
                  >
                    {idx + 1}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <View
          style={{
            flexDirection: layout.compact ? "column" : "row",
            gap: 10,
          }}
        >
          <ScrollView
            nestedScrollEnabled
            style={{
              flex: layout.compact ? undefined : 1.3,
              maxHeight: 280,
              backgroundColor: theme.colors.surface0,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: theme.colors.border,
            }}
          >
            <ScrollView
              horizontal
              nestedScrollEnabled
              contentContainerStyle={{ paddingVertical: 6, minWidth: "100%" }}
            >
              <View>
                {spec.code.map((lineText, idx) => {
                  const lineNo = idx + 1;
                  const isActive = lineNo === activeStep.line;
                  return (
                    <View
                      key={`line-${lineNo}`}
                      style={{
                        flexDirection: "row",
                        paddingHorizontal: 10,
                        paddingVertical: 2,
                        backgroundColor: isActive ? theme.colors.surface2 : "transparent",
                        borderLeftWidth: 3,
                        borderLeftColor: isActive ? chromeGraphic.accent : "transparent",
                      }}
                    >
                      <Text
                        style={{
                          width: 28,
                          color: isActive ? chromeAccent.accent : theme.colors.foregroundMuted,
                          fontSize: fontCode,
                          fontFamily: MONO_FONT,
                        }}
                      >
                        {lineNo}
                      </Text>
                      <Text
                        selectable
                        style={{
                          color: theme.colors.foreground,
                          fontSize: fontCode,
                          fontFamily: MONO_FONT,
                          fontWeight: isActive ? "600" : "400",
                        }}
                      >
                        {lineText || " "}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </ScrollView>
          </ScrollView>

          <View
            style={{
              flex: layout.compact ? undefined : 1,
              backgroundColor: theme.colors.surface0,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: theme.colors.border,
              padding: 10,
              gap: 8,
            }}
          >
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontXs, fontWeight: "600" }}>
              VARIABLES
            </Text>
            {activeStep.variables.length === 0 ? (
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontSm }}>
                (none)
              </Text>
            ) : (
              <View style={{ gap: 4 }}>
                {activeStep.variables.map((variable, idx) => {
                  const isChanged = changedNames.has(variable.name);
                  return (
                    <View
                      key={`var-${variable.name}-${idx}`}
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        gap: 8,
                        paddingHorizontal: 6,
                        paddingVertical: 3,
                        borderRadius: 4,
                        backgroundColor: isChanged ? theme.colors.surface2 : "transparent",
                      }}
                    >
                      <Text
                        style={{
                          color: isChanged ? chromeAccent.accent : theme.colors.foreground,
                          fontSize: fontCode,
                          fontFamily: MONO_FONT,
                          fontWeight: isChanged ? "600" : "400",
                        }}
                      >
                        {variable.name}
                        {variable.type ? ` : ${variable.type}` : ""}
                      </Text>
                      <Text
                        selectable
                        style={{
                          color: theme.colors.foreground,
                          fontSize: fontCode,
                          fontFamily: MONO_FONT,
                          flexShrink: 1,
                          textAlign: "right",
                        }}
                      >
                        {variable.value}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}

            {stack && stack.length > 0 ? (
              <View style={{ gap: 4, marginTop: 4 }}>
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontXs, fontWeight: "600" }}>
                  CALL STACK
                </Text>
                {stack.map((frame, idx) => (
                  <Text
                    key={`frame-${idx}`}
                    style={{
                      color: theme.colors.foreground,
                      fontSize: fontCode,
                      fontFamily: MONO_FONT,
                    }}
                  >
                    {idx === stack.length - 1 ? "→ " : "  "}
                    {frame}
                  </Text>
                ))}
              </View>
            ) : null}

            {activeStep.output ? (
              <View style={{ gap: 2, marginTop: 4 }}>
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontXs, fontWeight: "600" }}>
                  OUTPUT
                </Text>
                <Text
                  selectable
                  style={{
                    color: theme.colors.statusSuccess,
                    fontSize: fontCode,
                    fontFamily: MONO_FONT,
                  }}
                >
                  {activeStep.output}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        <View
          style={{
            padding: 10,
            borderRadius: 6,
            backgroundColor: theme.colors.surface2,
          }}
        >
          <Text style={{ color: theme.colors.foreground, fontSize: fontSm }}>
            {activeStep.explanation}
          </Text>
        </View>
      </View>
    </BlockFrame>
  );
}
