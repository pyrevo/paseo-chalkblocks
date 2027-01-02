import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PluginTheme } from "@getpaseo/plugin";
import {
  CATEGORICAL_PALETTE_SIZE,
  assignStableSeriesPaletteSlots,
  isLightTheme,
  pickReadableTextColor,
  resolveCategoricalSeriesColor,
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

function delinearize(l: number): number {
  const clamped = Math.min(1, Math.max(0, l));
  return Math.round(
    (clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055) * 255,
  );
}

const VIENOT_MATRICES = {
  deuteranopia: [
    [0.29031, 0.70969, 0],
    [0.29031, 0.70969, 0],
    [-0.02197, 0.02197, 1],
  ],
  protanopia: [
    [0.11238, 0.88762, 0],
    [0.11238, 0.88762, 0],
    [0.00401, -0.00401, 1],
  ],
  tritanopia: [
    [1, 0.14461, -0.14461],
    [0, 0.85924, 0.14076],
    [0, 0.85924, 0.14076],
  ],
} as const;

function simulateCvd(hex: string, m: readonly (readonly [number, number, number])[]): [number, number, number] {
  const [r, g, b] = parseHexRgb(hex).map(linearize) as [number, number, number];
  return [
    delinearize(m[0]![0] * r + m[0]![1] * g + m[0]![2] * b),
    delinearize(m[1]![0] * r + m[1]![1] * g + m[1]![2] * b),
    delinearize(m[2]![0] * r + m[2]![1] * g + m[2]![2] * b),
  ];
}

function redmeanDistance(a: [number, number, number], b: [number, number, number]): number {
  const rbar = (a[0] + b[0]) / 2;
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt((2 + rbar / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rbar) / 256) * db * db);
}

function hexHue(hex: string): number {
  const [r, g, b] = parseHexRgb(hex).map((v) => v / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return 0;
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return h * 60;
}

function hueDiff(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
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

  it("adjusts extreme low-contrast chromatic accents by role while preserving hue", () => {
    // Normal chromatic & monochrome accents stay byte-identical
    const catppuccin = makeTheme({ surface0: "#1e1e2e", accent: "#b4befe", accentForeground: "#11111b" }, "dark");
    assert.deepEqual(resolveChromeAccent(catppuccin, "text"), {
      accent: "#b4befe",
      accentForeground: "#11111b",
    });
    assert.deepEqual(resolveChromeAccent(catppuccin, "graphic"), {
      accent: "#b4befe",
      accentForeground: "#11111b",
    });

    // Pale yellow on white: adjusted for both text (>=4.5:1) and graphic (>=3.0:1), hue preserved
    const paleYellow = makeTheme({ surface0: "#ffffff", accent: "#fef08a", accentForeground: "#000000" }, "light");
    const origYellowHue = hexHue("#fef08a");
    const yText = resolveChromeAccent(paleYellow, "text");
    const yGraphic = resolveChromeAccent(paleYellow, "graphic");
    assert.ok(wcagContrast(yText.accent, "#ffffff") >= 4.5, `Expected yellow text >= 4.5, got ${wcagContrast(yText.accent, "#ffffff").toFixed(2)}`);
    assert.ok(wcagContrast(yGraphic.accent, "#ffffff") >= 3.0, `Expected yellow graphic >= 3.0, got ${wcagContrast(yGraphic.accent, "#ffffff").toFixed(2)}`);
    assert.ok(hueDiff(hexHue(yText.accent), origYellowHue) <= 2, `Hue drifted: ${hexHue(yText.accent)} vs ${origYellowHue}`);
    assert.ok(hueDiff(hexHue(yGraphic.accent), origYellowHue) <= 2);
    assert.ok(wcagContrast(yText.accent, yText.accentForeground) >= 4.5);

    // Dark navy on near-black: adjusted for both roles, hue preserved
    const darkNavy = makeTheme({ surface0: "#09090b", accent: "#1e3a8a", accentForeground: "#ffffff" }, "dark");
    const origNavyHue = hexHue("#1e3a8a");
    const nText = resolveChromeAccent(darkNavy, "text");
    const nGraphic = resolveChromeAccent(darkNavy, "graphic");
    assert.ok(wcagContrast(nText.accent, "#09090b") >= 4.5);
    assert.ok(wcagContrast(nGraphic.accent, "#09090b") >= 3.0);
    assert.ok(hueDiff(hexHue(nText.accent), origNavyHue) <= 2);
    assert.ok(hueDiff(hexHue(nGraphic.accent), origNavyHue) <= 2);
    assert.ok(wcagContrast(nText.accent, nText.accentForeground) >= 4.5);

    // Mid-contrast accent (~3.6:1 on white): graphic passes through verbatim, text adjusts to >= 4.5:1
    const midBlue = makeTheme({ surface0: "#ffffff", accent: "#3b82f6", accentForeground: "#ffffff" }, "light");
    const midRatio = wcagContrast("#3b82f6", "#ffffff");
    assert.ok(midRatio >= 3.0 && midRatio < 4.5, `Expected test fixture mid-contrast, got ${midRatio.toFixed(2)}`);
    assert.equal(resolveChromeAccent(midBlue, "graphic").accent, "#3b82f6");
    const midText = resolveChromeAccent(midBlue, "text");
    assert.notEqual(midText.accent, "#3b82f6");
    assert.ok(wcagContrast(midText.accent, "#ffffff") >= 4.5);
    assert.ok(hueDiff(hexHue(midText.accent), hexHue("#3b82f6")) <= 2);

    // Mid-gray surface (unreachable in one direction): returns safe higher-contrast color >= 4.5:1
    const midGray = makeTheme({ surface0: "#767676", accent: "#777777", accentForeground: "#000000" }, "dark");
    const mg = resolveChromeAccent(midGray, "text");
    assert.ok(wcagContrast(mg.accent, "#767676") >= 4.5);

    // Enclosing elevated surface (surface2) is honored independently of surface0
    const darkZinc = makeTheme({ surface0: "#18181b", surface2: "#2c2c31", accent: "#1e3a8a", accentForeground: "#fff" }, "dark");
    const onS2 = resolveChromeAccent(darkZinc, "text", darkZinc.colors.surface2);
    assert.ok(wcagContrast(onS2.accent, "#2c2c31") >= 4.5, `Expected >= 4.5 on surface2, got ${wcagContrast(onS2.accent, "#2c2c31").toFixed(2)}`);

    // OKLCH surface0 / accent and translucent rgba accent are evaluated properly
    const oklchSkin = makeTheme({ surface0: "oklch(0.99 0.005 90)", accent: "#fef08a", accentForeground: "#000" }, "light");
    const oklchAdj = resolveChromeAccent(oklchSkin, "text");
    assert.notEqual(oklchAdj.accent, "#fef08a");

    const translucentAccent = makeTheme({ surface0: "#000000", accent: "rgba(255,255,255,0.2)", accentForeground: "#000" }, "dark");
    const trAdj = resolveChromeAccent(translucentAccent, "text");
    assert.ok(wcagContrast(trAdj.accent, "#000000") >= 4.5);

    // Semi-transparent surface bails out untouched
    const semiSurface = makeTheme({ surface0: "rgba(0,0,0,0.5)", accent: "#111111", accentForeground: "#fff" }, "dark");
    assert.equal(resolveChromeAccent(semiSurface, "text").accent, "#111111");

    // Unparseable / transparent pass through untouched
    const bad = makeTheme({ accent: "var(--accent)", accentForeground: "#fff" }, "dark");
    assert.deepEqual(resolveChromeAccent(bad, "text"), { accent: "var(--accent)", accentForeground: "#fff" });
    const transparent = makeTheme({ accent: "rgba(255,255,255,0)", accentForeground: "#000" }, "dark");
    assert.deepEqual(resolveChromeAccent(transparent, "text"), { accent: "rgba(255,255,255,0)", accentForeground: "#000" });
  });
});

describe("6-series Okabe-Ito categorical palette and stable slot assignment", () => {
  it("provides 6 distinct, WCAG-verified, CVD-distinguishable colors on dark and light", () => {
    const dark = makeTheme({ surface0: "#18181b" }, "dark");
    const light = makeTheme({ surface0: "#ffffff" }, "light");

    const darkColors = Array.from({ length: CATEGORICAL_PALETTE_SIZE }, (_, i) =>
      resolveCategoricalSeriesColor(i, dark),
    );
    const lightColors = Array.from({ length: CATEGORICAL_PALETTE_SIZE }, (_, i) =>
      resolveCategoricalSeriesColor(i, light),
    );

    assert.equal(new Set(darkColors).size, 6);
    assert.equal(new Set(lightColors).size, 6);
    // Wraps safely on negative/NaN/overflow slot indices
    assert.equal(resolveCategoricalSeriesColor(-1, dark), darkColors[5]);
    assert.equal(resolveCategoricalSeriesColor(Number.NaN, dark), darkColors[0]);
    assert.equal(resolveCategoricalSeriesColor(6, dark), darkColors[0]);

    for (const [label, colors, s0, s2] of [
      ["dark", darkColors, "#18181b", "#2c2c31"],
      ["light", lightColors, "#ffffff", "#e4e4e7"],
    ] as const) {
      for (const hex of colors) {
        assert.ok(wcagContrast(hex, s0) >= 4.5, `${label} ${hex} surface0 contrast < 4.5`);
        assert.ok(wcagContrast(hex, s2) >= 3.0, `${label} ${hex} surface2 contrast < 3.0`);
      }
      for (const [cvdName, matrix] of Object.entries(VIENOT_MATRICES)) {
        let minDist = Infinity;
        for (let i = 0; i < colors.length; i += 1) {
          for (let j = i + 1; j < colors.length; j += 1) {
            minDist = Math.min(
              minDist,
              redmeanDistance(simulateCvd(colors[i]!, matrix), simulateCvd(colors[j]!, matrix)),
            );
          }
        }
        assert.ok(minDist >= 45, `${label} ${cvdName} minDist ${minDist.toFixed(1)} < 45`);
      }
    }
  });

  it("assigns 6 distinct slots stably independent of series order", () => {
    const names = ["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta"];
    const forward = assignStableSeriesPaletteSlots(names);
    assert.equal(new Set(forward).size, 6);

    const reversed = [...names].reverse();
    const backward = assignStableSeriesPaletteSlots(reversed);
    assert.equal(new Set(backward).size, 6);

    for (let i = 0; i < names.length; i += 1) {
      const revIdx = reversed.indexOf(names[i]!);
      assert.equal(forward[i], backward[revIdx], `Slot for "${names[i]}" shifted on reorder`);
    }

    // Normalization parity & duplicate names share the same slot without shifting unrelated series
    const normA = assignStableSeriesPaletteSlots(["  alpha ", "BETA"]);
    const normB = assignStableSeriesPaletteSlots(["Alpha", "beta"]);
    assert.deepEqual(normA, normB);

    const withDup = assignStableSeriesPaletteSlots(["Alpha", "alpha", "  ALPHA  ", "Beta"]);
    assert.equal(withDup[0], withDup[1]);
    assert.equal(withDup[1], withDup[2]);
    assert.notEqual(withDup[0], withDup[3]);

    assert.deepEqual(assignStableSeriesPaletteSlots([]), []);
    assert.equal(assignStableSeriesPaletteSlots(["a", "b", "c", "d", "e", "f", "g"]).length, 7);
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
