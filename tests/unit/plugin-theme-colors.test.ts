import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PluginTheme } from "@getpaseo/plugin";
import {
  isLightTheme,
  pickReadableTextColor,
  resolveChromeAccent,
  resolveHeatmapCellStyle,
  resolveReferenceLineColor,
  resolveSeriesColor,
  resolveThresholdColor,
  sampleHeatmapLegend,
} from "../../plugin/client/lib/theme-colors.ts";

function makeTheme(
  overrides: Partial<PluginTheme["colors"]> = {},
  appearance?: "light" | "dark",
): PluginTheme {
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

function parseHexRgb(hex: string): [number, number, number] {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  assert.ok(match, `Expected #rrggbb hex, got "${hex}"`);
  return [
    parseInt(match[1]!, 16),
    parseInt(match[2]!, 16),
    parseInt(match[3]!, 16),
  ];
}

function linearize(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex);
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

function wcagContrast(hexA: string, hexB: string): number {
  const a = luminance(hexA);
  const b = luminance(hexB);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

function rgbDistance(hexA: string, hexB: string): number {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

describe("isLightTheme", () => {
  it("respects explicit appearance when provided", () => {
    assert.equal(isLightTheme(makeTheme({ surface0: "#18181b" }, "light")), true);
    assert.equal(isLightTheme(makeTheme({ surface0: "#ffffff" }, "dark")), false);
  });

  it("infers light or dark from surface0 formats when appearance is omitted", () => {
    for (const surface0 of [
      "#ffffff",
      "#fafafa",
      "rgb(245, 245, 245)",
      "hsl(0, 0%, 95%)",
      "oklch(0.98 0 0)",
      "silver",
      "lightgray",
    ]) {
      assert.equal(
        isLightTheme(makeTheme({ surface0 })),
        true,
        `Expected "${surface0}" to infer light theme`,
      );
    }

    for (const surface0 of [
      "#18181b",
      "rgb(20, 20, 24)",
      "hsl(240, 10%, 10%)",
      "oklch(0.2 0.01 250)",
      "black",
      "rgba(255, 255, 255, 0)",
      "transparent",
      "var(--bg)",
      "",
    ]) {
      assert.equal(
        isLightTheme(makeTheme({ surface0 })),
        false,
        `Expected "${surface0}" to infer dark theme`,
      );
    }
  });
});

describe("resolveChromeAccent and resolveThresholdColor", () => {
  it("preserves native host accent and accentForeground verbatim across skins", () => {
    const macDarkMono = makeTheme({ accent: "#ffffff", accentForeground: "#18181b" }, "dark");
    assert.deepEqual(resolveChromeAccent(macDarkMono), {
      accent: "#ffffff",
      accentForeground: "#18181b",
    });

    const lightMono = makeTheme({ surface0: "#ffffff", accent: "#000000", accentForeground: "#ffffff" }, "light");
    assert.deepEqual(resolveChromeAccent(lightMono), {
      accent: "#000000",
      accentForeground: "#ffffff",
    });

    const androidGreen = makeTheme({ accent: "#22c55e", accentForeground: "#052e16" }, "dark");
    assert.deepEqual(resolveChromeAccent(androidGreen), {
      accent: "#22c55e",
      accentForeground: "#052e16",
    });
  });

  it("routes threshold accent tone through chrome accent and keeps host status tokens", () => {
    const macDarkMono = makeTheme({ accent: "#ffffff" }, "dark");
    assert.equal(resolveThresholdColor("accent", macDarkMono), "#ffffff");
    assert.equal(resolveThresholdColor("success", macDarkMono), "#22c55e");
    assert.equal(resolveThresholdColor("warning", macDarkMono), "#f59e0b");
    assert.equal(resolveThresholdColor("danger", macDarkMono), "#ef4444");
    assert.equal(resolveThresholdColor("neutral", macDarkMono), "#a1a1aa");

    const androidGreen = makeTheme({ accent: "#22c55e" }, "dark");
    assert.equal(resolveThresholdColor("accent", androidGreen), "#22c55e");
  });
});

describe("resolveSeriesColor (Layer 2 scientific categorical palette)", () => {
  it("is independent of host accent across white, green, red, and lavender skins", () => {
    const skins = [
      makeTheme({ accent: "#ffffff" }, "dark"),
      makeTheme({ accent: "#22c55e" }, "dark"),
      makeTheme({ accent: "#ef4444" }, "dark"),
      makeTheme({ accent: "#c4b5fd" }, "dark"),
    ];
    for (const color of ["accent", "warning", "success", "danger"] as const) {
      const resolved = skins.map((skin) => resolveSeriesColor(color, skin));
      assert.equal(new Set(resolved).size, 1, `Expected "${color}" to be host-accent-independent`);
    }
    assert.equal(resolveSeriesColor("muted", skins[0]!), "#a1a1aa");
  });

  it("achieves WCAG AA >= 4.5:1 contrast for all chromatic series colors on dark and light surfaces", () => {
    const dark = makeTheme({ surface0: "#18181b" }, "dark");
    const light = makeTheme({ surface0: "#ffffff" }, "light");

    for (const color of ["accent", "warning", "success", "danger"] as const) {
      const darkHex = resolveSeriesColor(color, dark);
      const darkRatio = wcagContrast(darkHex, "#18181b");
      assert.ok(darkRatio >= 4.5, `Dark "${color}" (${darkHex}) surface0 contrast ${darkRatio.toFixed(2)} < 4.5`);
      assert.ok(
        wcagContrast(darkHex, "#222226") >= 3.0 && wcagContrast(darkHex, "#2c2c31") >= 3.0,
        `Dark "${color}" (${darkHex}) elevated-surface contrast < 3.0`,
      );

      const lightHex = resolveSeriesColor(color, light);
      const lightRatio = wcagContrast(lightHex, "#ffffff");
      assert.ok(lightRatio >= 4.5, `Light "${color}" (${lightHex}) surface0 contrast ${lightRatio.toFixed(2)} < 4.5`);
      assert.ok(
        wcagContrast(lightHex, "#f4f4f5") >= 3.0 && wcagContrast(lightHex, "#e4e4e7") >= 3.0,
        `Light "${color}" (${lightHex}) elevated-surface contrast < 3.0`,
      );
    }

    assert.notEqual(resolveSeriesColor("accent", dark), resolveSeriesColor("accent", light));
  });

  it("resolves reference line colors from Layer 2 palette and foregroundMuted independently of host accent", () => {
    const darkMono = makeTheme({ accent: "#ffffff", foregroundMuted: "#a1a1aa" }, "dark");
    const darkGreen = makeTheme({ accent: "#22c55e", foregroundMuted: "#a1a1aa" }, "dark");
    const lightMono = makeTheme({ surface0: "#ffffff", accent: "#000000", foregroundMuted: "#52525b" }, "light");

    assert.equal(resolveReferenceLineColor("neutral", darkMono), "#a1a1aa");
    assert.equal(resolveReferenceLineColor("neutral", lightMono), "#52525b");
    for (const tone of ["accent", "success", "warning", "danger"] as const) {
      assert.equal(resolveReferenceLineColor(tone, darkMono), resolveSeriesColor(tone, darkMono));
      assert.equal(resolveReferenceLineColor(tone, darkGreen), resolveSeriesColor(tone, darkMono));
      assert.ok(wcagContrast(resolveReferenceLineColor(tone, darkMono), "#18181b") >= 4.5);
      assert.ok(wcagContrast(resolveReferenceLineColor(tone, lightMono), "#ffffff") >= 4.5);
    }
  });
});

describe("resolveHeatmapCellStyle and sampleHeatmapLegend", () => {
  it("guarantees valid hex and WCAG >= 4.5:1 text contrast across 1001 steps on all 4 ramps", () => {
    const dark = makeTheme({}, "dark");
    const light = makeTheme({ surface0: "#ffffff" }, "light");

    for (const [label, theme, isDiverging] of [
      ["dark-diverging", dark, true],
      ["light-diverging", light, true],
      ["dark-sequential", dark, false],
      ["light-sequential", light, false],
    ] as const) {
      for (let i = 0; i <= 1000; i += 1) {
        const u = i / 1000;
        const intensity = isDiverging ? Math.abs(u * 2 - 1) : u;
        const isNegative = isDiverging && u < 0.5;
        const style = resolveHeatmapCellStyle(intensity, isNegative, isDiverging, theme);
        assert.match(style.backgroundColor, /^#[0-9a-f]{6}$/);
        parseHexRgb(style.backgroundColor);
        parseHexRgb(style.textColor);
        const ratio = wcagContrast(style.backgroundColor, style.textColor);
        assert.ok(
          ratio >= 4.5,
          `${label} u=${u.toFixed(3)} bg=${style.backgroundColor} fg=${style.textColor} contrast=${ratio.toFixed(3)} < 4.5`,
        );
      }
    }
  });

  it("keeps diverging ramps luminance-symmetric and sequential ramps luminance-monotonic", () => {
    const dark = makeTheme({}, "dark");
    const light = makeTheme({ surface0: "#ffffff" }, "light");

    for (const [label, theme] of [
      ["dark", dark],
      ["light", light],
    ] as const) {
      for (let i = 0; i <= 100; i += 1) {
        const t = i / 100;
        const neg = resolveHeatmapCellStyle(t, true, true, theme);
        const pos = resolveHeatmapCellStyle(t, false, true, theme);
        const diff = Math.abs(luminance(neg.backgroundColor) - luminance(pos.backgroundColor));
        assert.ok(
          diff <= 0.08,
          `${label} diverging symmetry failed at t=${t.toFixed(2)}: |${luminance(neg.backgroundColor).toFixed(3)} - ${luminance(pos.backgroundColor).toFixed(3)}| = ${diff.toFixed(3)} > 0.08`,
        );
      }
    }

    let prevDarkLum = -Infinity;
    let prevLightLum = Infinity;
    for (let i = 0; i <= 100; i += 1) {
      const t = i / 100;
      const darkLum = luminance(resolveHeatmapCellStyle(t, false, false, dark).backgroundColor);
      const lightLum = luminance(resolveHeatmapCellStyle(t, false, false, light).backgroundColor);
      assert.ok(darkLum + 1e-3 >= prevDarkLum, `Dark Viridis not monotonic at t=${t.toFixed(2)}`);
      assert.ok(lightLum - 1e-3 <= prevLightLum, `Light YlGnBu not monotonic at t=${t.toFixed(2)}`);
      prevDarkLum = darkLum;
      prevLightLum = lightLum;
    }
    assert.ok(
      luminance(resolveHeatmapCellStyle(1, false, false, dark).backgroundColor) >
        luminance(resolveHeatmapCellStyle(0, false, false, dark).backgroundColor),
    );
    assert.ok(
      luminance(resolveHeatmapCellStyle(1, false, false, light).backgroundColor) <
        luminance(resolveHeatmapCellStyle(0, false, false, light).backgroundColor),
    );
  });

  it("clearly differentiates real correlation pairs and opposite signs independently of host accent", () => {
    const skins = [
      makeTheme({ accent: "#ffffff" }, "dark"),
      makeTheme({ accent: "#22c55e" }, "dark"),
      makeTheme({ accent: "#ef4444" }, "dark"),
    ];
    const base = skins[0]!;
    const neg71 = resolveHeatmapCellStyle(0.71, true, true, base).backgroundColor;
    const neg62 = resolveHeatmapCellStyle(0.62, true, true, base).backgroundColor;
    const pos96 = resolveHeatmapCellStyle(0.96, false, true, base).backgroundColor;
    const pos100 = resolveHeatmapCellStyle(1.0, false, true, base).backgroundColor;
    const pos71 = resolveHeatmapCellStyle(0.71, false, true, base).backgroundColor;
    const zero = resolveHeatmapCellStyle(0, false, true, base).backgroundColor;

    assert.notEqual(neg71, neg62, "Expected -0.71 and -0.62 to have distinct colors");
    assert.notEqual(pos96, pos100, "Expected 0.96 and 1.00 to have distinct colors");
    assert.ok(rgbDistance(neg71, pos71) > 100, `Expected -0.71 vs +0.71 distance > 100, got ${rgbDistance(neg71, pos71).toFixed(1)}`);
    assert.equal(zero, resolveHeatmapCellStyle(0, true, true, base).backgroundColor);

    for (const skin of skins) {
      assert.equal(resolveHeatmapCellStyle(0.71, true, true, skin).backgroundColor, neg71);
      assert.equal(resolveHeatmapCellStyle(0.71, false, true, skin).backgroundColor, pos71);
    }
  });

  it("clamps non-finite and out-of-range intensity safely", () => {
    const dark = makeTheme({}, "dark");
    const minSeq = resolveHeatmapCellStyle(0, false, false, dark);
    const maxSeq = resolveHeatmapCellStyle(1, false, false, dark);
    assert.deepEqual(resolveHeatmapCellStyle(Number.NaN, false, false, dark), minSeq);
    assert.deepEqual(resolveHeatmapCellStyle(-5, false, false, dark), minSeq);
    assert.deepEqual(resolveHeatmapCellStyle(Number.NEGATIVE_INFINITY, false, false, dark), minSeq);
    assert.deepEqual(resolveHeatmapCellStyle(99, false, false, dark), maxSeq);
    assert.deepEqual(resolveHeatmapCellStyle(Number.POSITIVE_INFINITY, false, false, dark), maxSeq);
  });

  it("samples legend swatches matching ramp endpoints and midpoint with safe step clamping", () => {
    const dark = makeTheme({}, "dark");
    const divLegend = sampleHeatmapLegend(true, dark, 9);
    assert.equal(divLegend.length, 9);
    assert.equal(divLegend[0], resolveHeatmapCellStyle(1, true, true, dark).backgroundColor);
    assert.equal(divLegend[4], resolveHeatmapCellStyle(0, false, true, dark).backgroundColor);
    assert.equal(divLegend[8], resolveHeatmapCellStyle(1, false, true, dark).backgroundColor);

    const seqLegend = sampleHeatmapLegend(false, dark, 9);
    assert.equal(seqLegend.length, 9);
    assert.equal(seqLegend[0], resolveHeatmapCellStyle(0, false, false, dark).backgroundColor);
    assert.equal(seqLegend[8], resolveHeatmapCellStyle(1, false, false, dark).backgroundColor);

    assert.equal(sampleHeatmapLegend(true, dark, 0).length, 2);
    assert.equal(sampleHeatmapLegend(true, dark, Number.NEGATIVE_INFINITY).length, 9);
    assert.equal(sampleHeatmapLegend(true, dark, Number.POSITIVE_INFINITY).length, 9);
    assert.equal(sampleHeatmapLegend(true, dark, 5.9).length, 5);
    assert.equal(sampleHeatmapLegend(true, dark, 100).length, 32);
    assert.equal(sampleHeatmapLegend(true, dark, Number.NaN).length, 9);
  });
});

describe("pickReadableTextColor", () => {
  it("picks the higher-contrast foreground over composited backgrounds", () => {
    assert.equal(
      pickReadableTextColor("#222226", "#4A9EF5", 0.4675, "#f4f4f5", "#0B1120"),
      "#f4f4f5",
    );
    assert.equal(
      pickReadableTextColor("#222226", "#4A9EF5", 0.85, "#f4f4f5", "#0B1120"),
      "#0B1120",
    );
    assert.equal(
      pickReadableTextColor("#ffffff", "#2563EB", 0.4675, "#18181b", "#FFFFFF"),
      "#18181b",
    );
    assert.equal(
      pickReadableTextColor("var(--bg)", "#4A9EF5", 0.5, "#f4f4f5", "#0B1120", "#f4f4f5"),
      "#f4f4f5",
    );
  });
});
