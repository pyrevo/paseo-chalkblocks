import type { PluginTheme } from "@getpaseo/plugin";
import type { ReferenceLineTone, SeriesColor } from "../../shared/chart.ts";
import type { ThresholdTone } from "../../shared/interactive.ts";

export interface VisualAccentPair {
  accent: string;
  accentForeground: string;
}

export interface HeatmapCellStyle {
  backgroundColor: string;
  textColor: string;
}

type RgbStop = readonly [number, number, number];

interface ParsedColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export type ChromeAccentRole = "text" | "graphic";

export const CATEGORICAL_PALETTE_SIZE = 6;

// Layer 2: appearance-aware Okabe-Ito-inspired categorical data palettes (host-accent-independent).
const DARK_DATA_PALETTE: Readonly<Record<Exclude<SeriesColor, "muted">, string>> = {
  accent: "#56B4E9",
  warning: "#E69F00",
  success: "#2FB380",
  danger: "#E0635A",
};

const LIGHT_DATA_PALETTE: Readonly<Record<Exclude<SeriesColor, "muted">, string>> = {
  accent: "#0072B2",
  warning: "#B05F00",
  success: "#008764",
  danger: "#C94A38",
};

// Layer 2: 6-series colorblind-safe categorical palettes (Okabe-Ito/Tol, CVD-checked).
const DARK_CATEGORICAL_PALETTE: readonly string[] = [
  "#56B4E9",
  "#E69F00",
  "#2FB380",
  "#E0635A",
  "#CC79A7",
  "#EFE055",
];

const LIGHT_CATEGORICAL_PALETTE: readonly string[] = [
  "#0072B2",
  "#B05F00",
  "#008764",
  "#C94A38",
  "#7E2F8E",
  "#332288",
];

// Layer 2: symmetric 5-stop diverging & monotonic sequential RGB ramps for heatmaps.
const DARK_DIVERGING_RAMP: readonly RgbStop[] = [
  [232, 104, 98],
  [143, 59, 67],
  [44, 48, 58],
  [43, 94, 142],
  [74, 152, 224],
];

const LIGHT_DIVERGING_RAMP: readonly RgbStop[] = [
  [184, 50, 63],
  [229, 138, 134],
  [241, 243, 245],
  [130, 182, 226],
  [33, 102, 172],
];

const DARK_SEQUENTIAL_RAMP: readonly RgbStop[] = [
  [40, 33, 71],
  [53, 82, 126],
  [37, 130, 142],
  [77, 179, 104],
  [217, 210, 56],
];

const LIGHT_SEQUENTIAL_RAMP: readonly RgbStop[] = [
  [237, 246, 229],
  [159, 214, 184],
  [65, 158, 194],
  [37, 91, 148],
  [25, 39, 87],
];

const NAMED_COLORS: Readonly<Record<string, ParsedColor>> = {
  white: { r: 255, g: 255, b: 255, a: 1 },
  black: { r: 0, g: 0, b: 0, a: 1 },
  gray: { r: 128, g: 128, b: 128, a: 1 },
  grey: { r: 128, g: 128, b: 128, a: 1 },
  silver: { r: 192, g: 192, b: 192, a: 1 },
  gainsboro: { r: 220, g: 220, b: 220, a: 1 },
  whitesmoke: { r: 245, g: 245, b: 245, a: 1 },
  dimgray: { r: 105, g: 105, b: 105, a: 1 },
  dimgrey: { r: 105, g: 105, b: 105, a: 1 },
  darkgray: { r: 169, g: 169, b: 169, a: 1 },
  darkgrey: { r: 169, g: 169, b: 169, a: 1 },
  lightgray: { r: 211, g: 211, b: 211, a: 1 },
  lightgrey: { r: 211, g: 211, b: 211, a: 1 },
};

function parseAlpha(token: string | undefined): number | null {
  if (token === undefined) return 1;
  const trimmed = token.trim();
  if (!trimmed) return null;
  if (trimmed.endsWith("%")) {
    const pct = Number(trimmed.slice(0, -1));
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) return null;
    return pct / 100;
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0 || num > 1) return null;
  return num;
}

function parsePercent(token: string): number | null {
  const trimmed = token.trim();
  if (!trimmed.endsWith("%")) return null;
  const numStr = trimmed.slice(0, -1);
  if (!numStr) return null;
  const num = Number(numStr);
  return Number.isFinite(num) ? num : null;
}

function parseHueDeg(token: string): number | null {
  const trimmed = token.trim();
  if (!trimmed) return null;
  if (trimmed.endsWith("deg")) {
    const n = Number(trimmed.slice(0, -3));
    return Number.isFinite(n) ? n : null;
  }
  if (trimmed.endsWith("rad")) {
    const n = Number(trimmed.slice(0, -3));
    return Number.isFinite(n) ? (n * 180) / Math.PI : null;
  }
  if (trimmed.endsWith("grad")) {
    const n = Number(trimmed.slice(0, -4));
    return Number.isFinite(n) ? n * 0.9 : null;
  }
  if (trimmed.endsWith("turn")) {
    const n = Number(trimmed.slice(0, -4));
    return Number.isFinite(n) ? n * 360 : null;
  }
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function splitCssArgs(body: string): { parts: string[]; alphaToken?: string } | null {
  const slashIdx = body.indexOf("/");
  if (slashIdx >= 0) {
    // CSS Color 4 slash syntax uses whitespace-separated components before "/".
    const main = body.slice(0, slashIdx).trim();
    const alphaToken = body.slice(slashIdx + 1).trim();
    if (!main || !alphaToken || main.includes(",") || alphaToken.includes("/")) return null;
    const parts = main.split(/\s+/);
    return parts.length === 3 ? { parts, alphaToken } : null;
  }
  if (body.includes(",")) {
    const parts = body.split(",").map((p) => p.trim());
    if (parts.some((p) => p.length === 0)) return null;
    if (parts.length === 3) return { parts };
    if (parts.length === 4) return { parts: parts.slice(0, 3), alphaToken: parts[3] };
    return null;
  }
  const parts = body.trim().split(/\s+/);
  return parts.length === 3 ? { parts } : null;
}

function hslToRgb(hDeg: number, sPct: number, lPct: number): [number, number, number] {
  const h = ((hDeg % 360) + 360) % 360;
  const s = Math.min(1, Math.max(0, sPct / 100));
  const l = Math.min(1, Math.max(0, lPct / 100));
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (h < 60) [r1, g1, b1] = [c, x, 0];
  else if (h < 120) [r1, g1, b1] = [x, c, 0];
  else if (h < 180) [r1, g1, b1] = [0, c, x];
  else if (h < 240) [r1, g1, b1] = [0, x, c];
  else if (h < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return [
    Math.round((r1 + m) * 255),
    Math.round((g1 + m) * 255),
    Math.round((b1 + m) * 255),
  ];
}

function parseColor(raw: string): ParsedColor | null {
  const value = raw.trim().toLowerCase();
  if (!value) return null;

  const named = NAMED_COLORS[value];
  if (named) return named;

  const hexMatch = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(value);
  if (hexMatch) {
    const hex = hexMatch[1]!;
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex[0]! + hex[0]!, 16);
      const g = parseInt(hex[1]! + hex[1]!, 16);
      const b = parseInt(hex[2]! + hex[2]!, 16);
      const a = hex.length === 4 ? parseInt(hex[3]! + hex[3]!, 16) / 255 : 1;
      return { r, g, b, a };
    }
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
    return { r, g, b, a };
  }

  const rgbMatch = /^rgba?\(([^)]+)\)$/.exec(value);
  if (rgbMatch) {
    const parsed = splitCssArgs(rgbMatch[1]!);
    if (!parsed) return null;
    const a = parseAlpha(parsed.alphaToken);
    if (a === null) return null;
    const channels: number[] = [];
    for (const token of parsed.parts) {
      if (token.endsWith("%")) {
        const pct = parsePercent(token);
        if (pct === null) return null;
        channels.push(Math.min(255, Math.max(0, (pct / 100) * 255)));
      } else {
        if (!token) return null;
        const num = Number(token);
        if (!Number.isFinite(num)) return null;
        channels.push(Math.min(255, Math.max(0, num)));
      }
    }
    return { r: channels[0]!, g: channels[1]!, b: channels[2]!, a };
  }

  const hslMatch = /^hsla?\(([^)]+)\)$/.exec(value);
  if (hslMatch) {
    const parsed = splitCssArgs(hslMatch[1]!);
    if (!parsed) return null;
    const h = parseHueDeg(parsed.parts[0]!);
    const s = parsePercent(parsed.parts[1]!);
    const l = parsePercent(parsed.parts[2]!);
    const a = parseAlpha(parsed.alphaToken);
    if (h === null || s === null || l === null || a === null) return null;
    if (s < 0 || s > 100 || l < 0 || l > 100) return null;
    const [r, g, b] = hslToRgb(h, s, l);
    return { r, g, b, a };
  }

  return null;
}

function parseOklch(raw: string): { l: number; c: number; h: number; a: number } | null {
  const value = raw.trim().toLowerCase();
  const match = /^oklch\(([^)]+)\)$/.exec(value);
  if (!match) return null;
  const parsed = splitCssArgs(match[1]!);
  if (!parsed) return null;
  const lToken = parsed.parts[0]!;
  const l = lToken.endsWith("%") ? (() => { const p = parsePercent(lToken); return p === null ? null : p / 100; })() : Number(lToken);
  const cToken = parsed.parts[1]!;
  const c = cToken.endsWith("%") ? (() => { const p = parsePercent(cToken); return p === null ? null : (p / 100) * 0.4; })() : Number(cToken);
  const h = parsed.parts[2] === "none" ? 0 : parseHueDeg(parsed.parts[2]!);
  const a = parseAlpha(parsed.alphaToken);
  if (l === null || !Number.isFinite(l) || l < 0 || l > 1) return null;
  if (c === null || !Number.isFinite(c) || c < 0) return null;
  if (h === null || a === null) return null;
  return { l, c, h, a };
}

function linearizeChannel(channel255: number): number {
  const s = channel255 / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(color: { r: number; g: number; b: number }): number {
  return (
    0.2126 * linearizeChannel(color.r) +
    0.7152 * linearizeChannel(color.g) +
    0.0722 * linearizeChannel(color.b)
  );
}

function contrastRatio(lumA: number, lumB: number): number {
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

function isLightSurface(color: string): boolean {
  const oklch = parseOklch(color);
  if (oklch) {
    if (oklch.a <= 0) return false;
    // OKLCH lightness ~0.73 corresponds roughly to WCAG relative luminance ~0.45.
    return oklch.l > 0.73;
  }
  const parsed = parseColor(color);
  if (!parsed || parsed.a <= 0) return false;
  return relativeLuminance(parsed) > 0.45;
}

export function isLightTheme(theme: PluginTheme): boolean {
  return (
    theme.appearance === "light" ||
    (theme.appearance === undefined && isLightSurface(theme.colors.surface0))
  );
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const r1 = r / 255;
  const g1 = g / 255;
  const b1 = b / 255;
  const max = Math.max(r1, g1, b1);
  const min = Math.min(r1, g1, b1);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l * 100];
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r1) h = (g1 - b1) / d + (g1 < b1 ? 6 : 0);
  else if (max === g1) h = (b1 - r1) / d + 2;
  else h = (r1 - g1) / d + 4;
  return [h * 60, s * 100, l * 100];
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
}

function adjustLightnessForContrast(
  h: number,
  s: number,
  startL: number,
  targetL: number,
  surfaceLum: number,
  minRatio: number,
): { hex: string; ratio: number; reached: boolean } {
  const [endR, endG, endB] = hslToRgb(h, s, targetL);
  const endHex = rgbToHex(endR, endG, endB);
  const endRatio = contrastRatio(relativeLuminance({ r: endR, g: endG, b: endB }), surfaceLum);
  if (endRatio < minRatio) {
    return { hex: endHex, ratio: endRatio, reached: false };
  }
  let nearL = startL;
  let farL = targetL;
  let bestHex = endHex;
  let bestRatio = endRatio;
  for (let iter = 0; iter < 20; iter += 1) {
    const midL = (nearL + farL) / 2;
    const [mr, mg, mb] = hslToRgb(h, s, midL);
    const ratio = contrastRatio(relativeLuminance({ r: mr, g: mg, b: mb }), surfaceLum);
    if (ratio >= minRatio) {
      bestHex = rgbToHex(mr, mg, mb);
      bestRatio = ratio;
      farL = midL;
    } else {
      nearL = midL;
    }
  }
  return { hex: bestHex, ratio: bestRatio, reached: true };
}

function delinearizeChannel(linear: number): number {
  const clamped = Math.min(1, Math.max(0, linear));
  const srgb = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
  return Math.round(srgb * 255);
}

function oklchToRgb(l: number, c: number, hDeg: number): [number, number, number] {
  const rad = (hDeg * Math.PI) / 180;
  const a = c * Math.cos(rad);
  const b = c * Math.sin(rad);

  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;

  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;

  const rLin = 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
  const gLin = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
  const bLin = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3;

  return [delinearizeChannel(rLin), delinearizeChannel(gLin), delinearizeChannel(bLin)];
}

function parseColorWithOklch(raw: string): ParsedColor | null {
  const oklch = parseOklch(raw);
  if (oklch) {
    const [r, g, b] = oklchToRgb(oklch.l, oklch.c, oklch.h);
    return { r, g, b, a: oklch.a };
  }
  return parseColor(raw);
}

// Layer 1: Native host UI chrome with role-based WCAG contrast guard (lightness-only, hue-preserving).
export function resolveChromeAccent(
  theme: PluginTheme,
  role: ChromeAccentRole = "text",
  surface: string = theme.colors.surface0,
): VisualAccentPair {
  const raw: VisualAccentPair = {
    accent: theme.colors.accent,
    accentForeground: theme.colors.accentForeground,
  };
  const accentParsed = parseColorWithOklch(theme.colors.accent);
  const surfaceParsed = parseColorWithOklch(surface);
  if (!accentParsed || accentParsed.a <= 0 || !surfaceParsed || surfaceParsed.a < 1) {
    return raw;
  }

  // Composite translucent accents over the opaque surface so contrast matches rendered pixels.
  const effectiveAccent =
    accentParsed.a < 1
      ? {
          r: surfaceParsed.r * (1 - accentParsed.a) + accentParsed.r * accentParsed.a,
          g: surfaceParsed.g * (1 - accentParsed.a) + accentParsed.g * accentParsed.a,
          b: surfaceParsed.b * (1 - accentParsed.a) + accentParsed.b * accentParsed.a,
        }
      : { r: accentParsed.r, g: accentParsed.g, b: accentParsed.b };

  const minRatio = role === "graphic" ? 3.0 : 4.5;
  const surfaceLum = relativeLuminance(surfaceParsed);
  const accentLum = relativeLuminance(effectiveAccent);
  if (contrastRatio(accentLum, surfaceLum) >= minRatio) {
    return raw;
  }

  const [h, s, l] = rgbToHsl(effectiveAccent.r, effectiveAccent.g, effectiveAccent.b);
  const primaryTarget = surfaceLum > 0.45 ? 0 : 100;
  const fallbackTarget = primaryTarget === 0 ? 100 : 0;

  const primary = adjustLightnessForContrast(h, s, l, primaryTarget, surfaceLum, minRatio);
  const chosen = primary.reached
    ? primary
    : (() => {
        const secondary = adjustLightnessForContrast(h, s, l, fallbackTarget, surfaceLum, minRatio);
        return secondary.ratio > primary.ratio ? secondary : primary;
      })();

  const adjustedFg = pickReadableTextColor(
    chosen.hex,
    chosen.hex,
    1,
    "#FFFFFF",
    "#000000",
    theme.colors.accentForeground,
  );
  return {
    accent: chosen.hex,
    accentForeground: adjustedFg,
  };
}

// Layer 2: Host-accent-independent scientific categorical palette (Okabe-Ito-inspired).
export function resolveSeriesColor(color: SeriesColor, theme: PluginTheme): string {
  if (color === "muted") {
    return theme.colors.foregroundMuted;
  }
  const palette = isLightTheme(theme) ? LIGHT_DATA_PALETTE : DARK_DATA_PALETTE;
  return palette[color];
}

export function resolveCategoricalSeriesColor(slot: number, theme: PluginTheme): string {
  const palette = isLightTheme(theme) ? LIGHT_CATEGORICAL_PALETTE : DARK_CATEGORICAL_PALETTE;
  const safe = Number.isFinite(slot) ? Math.trunc(slot) : 0;
  const idx = ((safe % CATEGORICAL_PALETTE_SIZE) + CATEGORICAL_PALETTE_SIZE) % CATEGORICAL_PALETTE_SIZE;
  return palette[idx]!;
}

function hashSeriesName(name: string): number {
  const normalized = name.trim().toLowerCase();
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

// Order-independent deterministic slot assignment for a fixed set of series names (duplicates share the same slot).
export function assignStableSeriesPaletteSlots(names: readonly string[]): number[] {
  const count = names.length;
  if (count === 0) return [];
  const uniqueMap = new Map<string, { normalized: string; hash: number }>();
  for (const name of names) {
    const normalized = name.trim().toLowerCase();
    if (!uniqueMap.has(normalized)) {
      uniqueMap.set(normalized, { normalized, hash: hashSeriesName(normalized) });
    }
  }
  const uniqueEntries = [...uniqueMap.values()].sort((a, b) => {
    if (a.hash !== b.hash) return a.hash - b.hash;
    return a.normalized < b.normalized ? -1 : a.normalized > b.normalized ? 1 : 0;
  });

  const assigned = new Map<string, number>();
  const used = new Set<number>();
  for (const entry of uniqueEntries) {
    let slot = entry.hash % CATEGORICAL_PALETTE_SIZE;
    if (used.size < CATEGORICAL_PALETTE_SIZE) {
      let probes = 0;
      while (used.has(slot) && probes < CATEGORICAL_PALETTE_SIZE) {
        slot = (slot + 1) % CATEGORICAL_PALETTE_SIZE;
        probes += 1;
      }
      used.add(slot);
    }
    assigned.set(entry.normalized, slot);
  }
  return names.map((name) => assigned.get(name.trim().toLowerCase()) ?? 0);
}

// Layer 2: Host-accent-independent reference line color (neutral uses foregroundMuted).
export function resolveReferenceLineColor(
  tone: ReferenceLineTone,
  theme: PluginTheme,
): string {
  if (tone === "neutral") {
    return theme.colors.foregroundMuted;
  }
  return resolveSeriesColor(tone, theme);
}

// Layer 1: Semantic status tokens for UI badges / verdicts.
export function resolveThresholdColor(tone: ThresholdTone, theme: PluginTheme): string {
  switch (tone) {
    case "accent":
      return resolveChromeAccent(theme, "text").accent;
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

function toHexByte(channel: number): string {
  return Math.min(255, Math.max(0, Math.round(channel)))
    .toString(16)
    .padStart(2, "0");
}

function interpolateRgbRamp(stops: readonly RgbStop[], t: number): string {
  const clamped = Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0;
  const maxIndex = stops.length - 1;
  const scaled = clamped * maxIndex;
  const lowIndex = Math.min(maxIndex, Math.floor(scaled));
  const highIndex = Math.min(maxIndex, lowIndex + 1);
  const localT = scaled - lowIndex;
  const a = stops[lowIndex]!;
  const b = stops[highIndex]!;
  const r = a[0] + (b[0] - a[0]) * localT;
  const g = a[1] + (b[1] - a[1]) * localT;
  const bl = a[2] + (b[2] - a[2]) * localT;
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(bl)}`;
}

function selectHeatmapRamp(isDiverging: boolean, theme: PluginTheme): readonly RgbStop[] {
  const light = isLightTheme(theme);
  if (isDiverging) {
    return light ? LIGHT_DIVERGING_RAMP : DARK_DIVERGING_RAMP;
  }
  return light ? LIGHT_SEQUENTIAL_RAMP : DARK_SEQUENTIAL_RAMP;
}

export function resolveHeatmapCellStyle(
  intensity: number,
  isNegative: boolean,
  isDiverging: boolean,
  theme: PluginTheme,
): HeatmapCellStyle {
  const safeIntensity = Number.isNaN(intensity) ? 0 : Math.min(1, Math.max(0, intensity));
  const t = isDiverging
    ? ((isNegative ? -safeIntensity : safeIntensity) + 1) / 2
    : safeIntensity;
  const ramp = selectHeatmapRamp(isDiverging, theme);
  const backgroundColor = interpolateRgbRamp(ramp, t);
  const textColor = pickReadableTextColor(
    backgroundColor,
    backgroundColor,
    1,
    "#FFFFFF",
    "#000000",
    "#FFFFFF",
  );
  return { backgroundColor, textColor };
}

export function sampleHeatmapLegend(
  isDiverging: boolean,
  theme: PluginTheme,
  steps = 9,
): string[] {
  const count = Math.max(2, Math.min(32, Math.trunc(Number.isFinite(steps) ? steps : 9)));
  const ramp = selectHeatmapRamp(isDiverging, theme);
  return Array.from({ length: count }, (_, i) => interpolateRgbRamp(ramp, i / (count - 1)));
}

export function pickReadableTextColor(
  surfaceBg: string,
  overlayColor: string,
  overlayOpacity: number,
  candidateA: string,
  candidateB: string,
  fallback: string = candidateA,
): string {
  const bg = parseColor(surfaceBg);
  const fg = parseColor(overlayColor);
  const cA = parseColor(candidateA);
  const cB = parseColor(candidateB);
  if (!bg || !fg || !cA || !cB) return fallback;
  const alpha = Math.min(1, Math.max(0, overlayOpacity * fg.a));
  const composited = {
    r: bg.r * (1 - alpha) + fg.r * alpha,
    g: bg.g * (1 - alpha) + fg.g * alpha,
    b: bg.b * (1 - alpha) + fg.b * alpha,
  };
  const bgLum = relativeLuminance(composited);
  const ratioA = contrastRatio(bgLum, relativeLuminance(cA));
  const ratioB = contrastRatio(bgLum, relativeLuminance(cB));
  return ratioA >= ratioB ? candidateA : candidateB;
}
