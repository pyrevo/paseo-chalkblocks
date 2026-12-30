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
  y: "ŷ",
  x: "x̂",
  p: "p̂",
  w: "ŵ",
};

const BAR_MAP: Readonly<Record<string, string>> = {
  x: "x̄",
  y: "ȳ",
};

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
  let text = raw.trim();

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

  for (let pass = 0; pass < 4; pass += 1) {
    const next = text
      .replace(/\\sqrt\{([^{}]+)\}/g, "√($1)")
      .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1) / ($2)");
    if (next === text) break;
    text = next;
  }

  text = text.replace(/\^\{([^{}]+)\}|\^([0-9+\-niT])/g, (match, braced?: string, single?: string) => {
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

  return text;
}
