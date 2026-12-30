const LATEX_COMMANDS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\\sum(?![a-zA-Z])/g, "∑"],
  [/\\prod(?![a-zA-Z])/g, "∏"],
  [/\\int(?![a-zA-Z])/g, "∫"],
  [/\\partial(?![a-zA-Z])/g, "∂"],
  [/\\nabla(?![a-zA-Z])/g, "∇"],
  [/\\infty(?![a-zA-Z])/g, "∞"],
  [/\\cdot(?![a-zA-Z])/g, "·"],
  [/\\times(?![a-zA-Z])/g, "×"],
  [/\\pm(?![a-zA-Z])/g, "±"],
  [/\\leq?(?![a-zA-Z])/g, "≤"],
  [/\\geq?(?![a-zA-Z])/g, "≥"],
  [/\\neq?(?![a-zA-Z])/g, "≠"],
  [/\\approx(?![a-zA-Z])/g, "≈"],
  [/\\equiv(?![a-zA-Z])/g, "≡"],
  [/\\(?:to|rightarrow)(?![a-zA-Z])/g, "→"],
  [/\\leftarrow(?![a-zA-Z])/g, "←"],
  [/\\in(?![a-zA-Z])/g, "∈"],
  [/\\alpha(?![a-zA-Z])/g, "α"],
  [/\\beta(?![a-zA-Z])/g, "β"],
  [/\\gamma(?![a-zA-Z])/g, "γ"],
  [/\\delta(?![a-zA-Z])/g, "δ"],
  [/\\Delta(?![a-zA-Z])/g, "Δ"],
  [/\\(?:epsilon|varepsilon)(?![a-zA-Z])/g, "ε"],
  [/\\theta(?![a-zA-Z])/g, "θ"],
  [/\\lambda(?![a-zA-Z])/g, "λ"],
  [/\\mu(?![a-zA-Z])/g, "μ"],
  [/\\pi(?![a-zA-Z])/g, "π"],
  [/\\sigma(?![a-zA-Z])/g, "σ"],
  [/\\Sigma(?![a-zA-Z])/g, "Σ"],
  [/\\(?:phi|varphi)(?![a-zA-Z])/g, "φ"],
  [/\\omega(?![a-zA-Z])/g, "ω"],
  [/\\log(?![a-zA-Z])/g, "log"],
  [/\\exp(?![a-zA-Z])/g, "exp"],
  [/\\min(?![a-zA-Z])/g, "min"],
  [/\\max(?![a-zA-Z])/g, "max"],
];

const SUPERSCRIPTS: Readonly<Record<string, string>> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "+": "⁺",
  "-": "⁻",
  "n": "ⁿ",
  "i": "ⁱ",
  "T": "ᵀ",
  "x": "ˣ",
};

const SUBSCRIPTS: Readonly<Record<string, string>> = {
  "0": "₀",
  "1": "₁",
  "2": "₂",
  "3": "₃",
  "4": "₄",
  "5": "₅",
  "6": "₆",
  "7": "₇",
  "8": "₈",
  "9": "₉",
  "+": "₊",
  "-": "₋",
  "=": "₌",
  "a": "ₐ",
  "e": "ₑ",
  "h": "ₕ",
  "i": "ᵢ",
  "j": "ⱼ",
  "k": "ₖ",
  "l": "ₗ",
  "m": "ₘ",
  "n": "ₙ",
  "o": "ₒ",
  "p": "ₚ",
  "r": "ᵣ",
  "s": "ₛ",
  "t": "ₜ",
  "u": "ᵤ",
  "v": "ᵥ",
  "x": "ₓ",
};

const HAT_MAP: Readonly<Record<string, string>> = {
  a: "â",
  c: "ĉ",
  e: "ê",
  g: "ĝ",
  h: "ĥ",
  i: "î",
  j: "ĵ",
  o: "ô",
  p: "p̂",
  s: "ŝ",
  u: "û",
  w: "ŵ",
  x: "x̂",
  y: "ŷ",
  z: "ẑ",
};

const BAR_MAP: Readonly<Record<string, string>> = {
  a: "ā",
  e: "ē",
  i: "ī",
  o: "ō",
  u: "ū",
  x: "x̄",
  y: "ȳ",
};

const FRACTION_OPERATOR_RE = /[\s+\-−*·×/=±≤≥≠≈≡]/;

function needsFractionParens(operand: string): boolean {
  let depth = 0;
  for (const ch of operand) {
    if (ch === "(" || ch === "{") {
      depth += 1;
    } else if (ch === ")" || ch === "}") {
      depth -= 1;
      if (depth < 0) return true;
    } else if (depth === 0 && FRACTION_OPERATOR_RE.test(ch)) {
      return true;
    }
  }
  return depth !== 0;
}

const ADJACENT_BEFORE_RE = /[a-zA-Z0-9_)}\u0370-\u03FF\u2070-\u209F]/;
const ADJACENT_AFTER_RE = /^(?:\\frac|[a-zA-Z0-9_(\u0370-\u03FF])/;

function formatFraction(
  match: string,
  numRaw: string,
  denRaw: string,
  offset: number,
  source: string,
): string {
  const num = numRaw.trim();
  const den = denRaw.trim();
  if (!num || !den) return match;
  const numNeeds = needsFractionParens(num);
  const denNeeds = needsFractionParens(den);
  const formatted =
    !numNeeds && !denNeeds
      ? `${num}/${den}`
      : `${numNeeds ? `(${num})` : num} / ${denNeeds ? `(${den})` : den}`;
  const before = offset > 0 ? (source[offset - 1] ?? "") : "";
  const after = source.slice(offset + match.length);
  const isAdjacent = ADJACENT_BEFORE_RE.test(before) || ADJACENT_AFTER_RE.test(after);
  return isAdjacent ? `(${formatted})` : formatted;
}

export function hasCombiningDiacritic(text: string): boolean {
  return /[\u0300-\u036f]/.test(text);
}

function mapChars(text: string, table: Readonly<Record<string, string>>): string | null {
  let out = "";
  for (const ch of text) {
    const mapped = table[ch];
    if (!mapped) return null;
    out += mapped;
  }
  return out;
}

function hasUnescapedDollar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    if (value[i] === "$" && value[i - 1] !== "\\") return true;
  }
  return false;
}

export function formatMathExpression(raw: string): string {
  let text = raw.trim().normalize("NFC");

  if (text.startsWith("$$") && text.endsWith("$$") && text.length > 4) {
    const inner = text.slice(2, -2);
    if (!hasUnescapedDollar(inner)) {
      text = inner.trim();
    }
  } else if (text.startsWith("$") && text.endsWith("$") && text.length > 2) {
    const inner = text.slice(1, -1);
    if (!hasUnescapedDollar(inner)) {
      text = inner.trim();
    }
  }

  text = text.replace(/\\\$/g, "$");

  for (const [pattern, replacement] of LATEX_COMMANDS) {
    text = text.replace(pattern, replacement);
  }

  text = text.replace(/\\hat\{([a-zA-Z\u0370-\u03FF])\}/g, (_m, ch: string) => HAT_MAP[ch] ?? `${ch}\u0302`);
  text = text.replace(/\\bar\{([a-zA-Z\u0370-\u03FF])\}/g, (_m, ch: string) => BAR_MAP[ch] ?? `${ch}\u0304`);

  text = text.replace(/\^\{([^{}]+)\}|\^([0-9+\-niTx])/g, (match, braced?: string, single?: string) => {
    const token = braced ?? single ?? "";
    return mapChars(token, SUPERSCRIPTS) ?? match;
  });

  text = text.replace(
    /_\{([^{}]+)\}|(?<![a-zA-Z]{2})_([0-9]+|[+\-aehijklmnoprstuvx])(?![a-zA-Z0-9_])/g,
    (match, braced?: string, single?: string) => {
      const token = braced ?? single ?? "";
      return mapChars(token, SUBSCRIPTS) ?? match;
    },
  );

  for (let pass = 0; pass < 4; pass += 1) {
    const next = text
      .replace(/\\sqrt\{([^{}]+)\}/g, "√($1)")
      .replace(
        /\\frac\{([^{}]+)\}\{([^{}]+)\}/g,
        (match, num: string, den: string, offset: number, source: string) =>
          formatFraction(match, num, den, offset, source),
      );
    if (next === text) break;
    text = next;
  }

  return text;
}
