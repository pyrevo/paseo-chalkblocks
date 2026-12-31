import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PluginTheme } from "@getpaseo/plugin";
import {
  isMonochromeColor,
  pickReadableTextColor,
  resolveSeriesColor,
  resolveThresholdColor,
  resolveVisualAccent,
} from "../../plugin/client/lib/theme-colors.ts";

function makeTheme(overrides: Partial<PluginTheme["colors"]> = {}, appearance?: "light" | "dark"): PluginTheme {
  return {
    ...(appearance !== undefined ? { appearance } : {}),
    colors: {
      surface0: "#18181b",
      surface1: "#222226",
      surface2: "#2c2c31",
      border: "#3f3f46",
      foreground: "#f4f4f5",
      foregroundMuted: "#a1a1aa",
      accent: "#ffffff",
      accentForeground: "#18181b",
      statusSuccess: "#22c55e",
      statusWarning: "#f59e0b",
      statusDanger: "#ef4444",
      ...overrides,
    },
  };
}

describe("isMonochromeColor", () => {
  it("detects monochrome hex, rgb/rgba, hsl/hsla, oklch, and named neutral colors", () => {
    for (const color of [
      "#fff",
      "#ffffff",
      "#000",
      "#000000",
      "#e5e5e5",
      "#222222ff",
      "#f4f4f5",
      "rgb(255, 255, 255)",
      "rgba(240, 240, 240, 0.9)",
      "rgb(250 250 250 / 1)",
      "rgb(95%, 95%, 95%)",
      "hsl(0, 0%, 100%)",
      "hsl(120deg 0% 100%)",
      "hsl(120, 100%, 100%)",
      "hsl(120, 100%, 0%)",
      "hsla(210, 4%, 80%, 1)",
      "oklch(0.95 0 0)",
      "oklch(95% 0 0)",
      "oklch(0.95 1% 250)",
      "oklch(0.2 0.01 250)",
      "oklch(100% 0.2 250)",
      "oklch(0% 0.2 250)",
      "white",
      "BLACK",
      "gray",
      "grey",
      "silver",
    ]) {
      assert.equal(isMonochromeColor(color), true, `Expected "${color}" to be detected as monochrome`);
    }
  });

  it("returns false for chromatic, transparent, malformed, and unknown strings", () => {
    for (const color of [
      "#22c55e",
      "#3b82f6",
      "#f59e0b",
      "#ef4444",
      "#6366f1",
      "#fff0",
      "#ffffff00",
      "rgba(255, 255, 255, 0)",
      "rgb(255 255 255 / 0)",
      "transparent",
      "rgb(59, 130, 246)",
      "hsl(142, 71%, 45%)",
      "hsl(120deg 50% 50%)",
      "oklch(0.65 0.18 250)",
      "rgb(0, , 0)",
      "rgb(10, 10, 10, garbage)",
      "rgb(0, 0, 0 / 0.5)",
      "hsl(0, 5%, garbage)",
      "oklch(garbage 0.01 garbage)",
      "var(--accent)",
      "",
      "not-a-color",
    ]) {
      assert.equal(isMonochromeColor(color), false, `Expected "${color}" NOT to be monochrome`);
    }
  });
});

describe("resolveVisualAccent", () => {
  it("preserves host accent and accentForeground verbatim when chromatic", () => {
    const androidGreen = makeTheme(
      { accent: "#22c55e", accentForeground: "#052e16" },
      "dark",
    );
    assert.deepEqual(resolveVisualAccent(androidGreen), {
      accent: "#22c55e",
      accentForeground: "#052e16",
    });
  });

  it("falls back to dark OpenGhost blue when accent is monochrome on dark themes", () => {
    const darkExplicit = makeTheme({ accent: "#ffffff", accentForeground: "#18181b" }, "dark");
    assert.deepEqual(resolveVisualAccent(darkExplicit), {
      accent: "#4A9EF5",
      accentForeground: "#0B1120",
    });

    const darkInferred = makeTheme({ surface0: "#18181b", accent: "#e4e4e7" });
    assert.deepEqual(resolveVisualAccent(darkInferred), {
      accent: "#4A9EF5",
      accentForeground: "#0B1120",
    });

    const transparentSurface = makeTheme({ surface0: "rgba(255, 255, 255, 0)", accent: "#fff" });
    assert.deepEqual(resolveVisualAccent(transparentSurface), {
      accent: "#4A9EF5",
      accentForeground: "#0B1120",
    });
  });

  it("falls back to light OpenGhost blue when accent is monochrome on light themes", () => {
    const lightExplicit = makeTheme(
      { surface0: "#ffffff", accent: "#000000", accentForeground: "#ffffff" },
      "light",
    );
    assert.deepEqual(resolveVisualAccent(lightExplicit), {
      accent: "#2563EB",
      accentForeground: "#FFFFFF",
    });

    for (const surface0 of ["#fafafa", "silver", "lightgray", "hsl(0, 0%, 95%)", "oklch(0.98 0 0)"]) {
      const inferred = makeTheme({ surface0, accent: "#18181b" });
      assert.deepEqual(
        resolveVisualAccent(inferred),
        { accent: "#2563EB", accentForeground: "#FFFFFF" },
        `Expected light fallback for surface0="${surface0}"`,
      );
    }
  });
});

describe("resolveSeriesColor, resolveThresholdColor, and pickReadableTextColor", () => {
  it("routes accent through resolveVisualAccent and preserves semantic status tokens", () => {
    const darkMono = makeTheme({ accent: "#ffffff" }, "dark");
    assert.equal(resolveSeriesColor("accent", darkMono), "#4A9EF5");
    assert.equal(resolveSeriesColor("warning", darkMono), "#f59e0b");
    assert.equal(resolveSeriesColor("success", darkMono), "#22c55e");
    assert.equal(resolveSeriesColor("danger", darkMono), "#ef4444");
    assert.equal(resolveSeriesColor("muted", darkMono), "#a1a1aa");

    assert.equal(resolveThresholdColor("accent", darkMono), "#4A9EF5");
    assert.equal(resolveThresholdColor("success", darkMono), "#22c55e");
    assert.equal(resolveThresholdColor("warning", darkMono), "#f59e0b");
    assert.equal(resolveThresholdColor("danger", darkMono), "#ef4444");
    assert.equal(resolveThresholdColor("neutral", darkMono), "#a1a1aa");

    const lightMono = makeTheme({ surface0: "#ffffff", accent: "#000000" }, "light");
    assert.equal(resolveSeriesColor("accent", lightMono), "#2563EB");
    assert.equal(resolveThresholdColor("accent", lightMono), "#2563EB");

    const androidGreen = makeTheme({ accent: "#22c55e" }, "dark");
    assert.equal(resolveSeriesColor("accent", androidGreen), "#22c55e");
  });

  it("picks the higher-contrast foreground over composited heatmap cell backgrounds", () => {
    // Dark theme at intensity=0.55 (alpha=0.4675): #f4f4f5 beats #0B1120 decisively.
    assert.equal(
      pickReadableTextColor("#222226", "#4A9EF5", 0.4675, "#f4f4f5", "#0B1120"),
      "#f4f4f5",
    );
    // Dark theme at full intensity=1.0 (alpha=0.85): #0B1120 beats #f4f4f5.
    assert.equal(
      pickReadableTextColor("#222226", "#4A9EF5", 0.85, "#f4f4f5", "#0B1120"),
      "#0B1120",
    );
    // Light theme at intensity=0.55 (alpha=0.4675): dark foreground beats white.
    assert.equal(
      pickReadableTextColor("#ffffff", "#2563EB", 0.4675, "#18181b", "#FFFFFF"),
      "#18181b",
    );
    // Unparseable inputs return explicit fallback cleanly.
    assert.equal(
      pickReadableTextColor("var(--bg)", "#4A9EF5", 0.5, "#f4f4f5", "#0B1120", "#f4f4f5"),
      "#f4f4f5",
    );
  });
});
