import { Platform } from "react-native";

export const MONO_FONT = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

export function clampFontSize(size: number): number {
  return Math.max(10, size);
}
