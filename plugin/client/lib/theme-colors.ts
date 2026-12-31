import type { PluginTheme } from "@getpaseo/plugin";
import type { SeriesColor } from "../../shared/chart.ts";
import type { ThresholdTone } from "../../shared/interactive.ts";

export interface VisualAccentPair {
  accent: string;
  accentForeground: string;
}

interface ParsedColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

const DARK_FALLBACK_ACCENT: VisualAccentPair = {
  accent: "#4A9EF5",
  accentForeground: "#0B1120",
};

const LIGHT_FALLBACK_ACCENT: VisualAccentPair = {
  accent: "#2563EB",
  accentForeground: "#FFFFFF",
};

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

export function isMonochromeColor(color: string): boolean {
  const oklch = parseOklch(color);
  if (oklch) {
    if (oklch.a <= 0) return false;
    return oklch.c <= 0.02 || oklch.l <= 0.005 || oklch.l >= 0.995;
  }

  const parsed = parseColor(color);
  if (!parsed || parsed.a <= 0) return false;
  const max = Math.max(parsed.r, parsed.g, parsed.b);
  const min = Math.min(parsed.r, parsed.g, parsed.b);
  // Low channel spread covers pure white/black/gray plus slightly tinted neutrals (e.g. #e4e4e7, #f4f4f5).
  return max - min <= 14;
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

export function resolveVisualAccent(theme: PluginTheme): VisualAccentPair {
  if (!isMonochromeColor(theme.colors.accent)) {
    return {
      accent: theme.colors.accent,
      accentForeground: theme.colors.accentForeground,
    };
  }
  const isLight =
    theme.appearance === "light" ||
    (theme.appearance === undefined && isLightSurface(theme.colors.surface0));
  return isLight ? LIGHT_FALLBACK_ACCENT : DARK_FALLBACK_ACCENT;
}

export function resolveSeriesColor(color: SeriesColor, theme: PluginTheme): string {
  switch (color) {
    case "accent":
      return resolveVisualAccent(theme).accent;
    case "warning":
      return theme.colors.statusWarning;
    case "success":
      return theme.colors.statusSuccess;
    case "danger":
      return theme.colors.statusDanger;
    case "muted":
      return theme.colors.foregroundMuted;
  }
}

export function resolveThresholdColor(tone: ThresholdTone, theme: PluginTheme): string {
  switch (tone) {
    case "accent":
      return resolveVisualAccent(theme).accent;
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
