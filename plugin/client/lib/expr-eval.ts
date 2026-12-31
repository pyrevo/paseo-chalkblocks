import { formatNumber } from "./chart-math.ts";

const MAX_EXPR_LENGTH = 240;
const MAX_TOKENS = 128;
const MAX_DEPTH = 32;

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const CONSTANTS: Readonly<Record<string, number>> = {
  pi: Math.PI,
  e: Math.E,
};

interface FuncDef {
  minArgs: number;
  maxArgs: number;
  fn: (args: number[]) => number;
}

const FUNCTIONS: Readonly<Record<string, FuncDef>> = {
  abs: { minArgs: 1, maxArgs: 1, fn: ([x]) => Math.abs(x ?? Number.NaN) },
  sqrt: { minArgs: 1, maxArgs: 1, fn: ([x]) => Math.sqrt(x ?? Number.NaN) },
  log: { minArgs: 1, maxArgs: 1, fn: ([x]) => Math.log(x ?? Number.NaN) },
  log10: { minArgs: 1, maxArgs: 1, fn: ([x]) => Math.log10(x ?? Number.NaN) },
  exp: { minArgs: 1, maxArgs: 1, fn: ([x]) => Math.exp(x ?? Number.NaN) },
  sin: { minArgs: 1, maxArgs: 1, fn: ([x]) => Math.sin(x ?? Number.NaN) },
  cos: { minArgs: 1, maxArgs: 1, fn: ([x]) => Math.cos(x ?? Number.NaN) },
  tan: { minArgs: 1, maxArgs: 1, fn: ([x]) => Math.tan(x ?? Number.NaN) },
  floor: { minArgs: 1, maxArgs: 1, fn: ([x]) => Math.floor(x ?? Number.NaN) },
  ceil: { minArgs: 1, maxArgs: 1, fn: ([x]) => Math.ceil(x ?? Number.NaN) },
  round: { minArgs: 1, maxArgs: 1, fn: ([x]) => Math.round(x ?? Number.NaN) },
  sign: { minArgs: 1, maxArgs: 1, fn: ([x]) => Math.sign(x ?? Number.NaN) },
  pow: { minArgs: 2, maxArgs: 2, fn: ([a, b]) => Math.pow(a ?? Number.NaN, b ?? Number.NaN) },
  clamp: {
    minArgs: 3,
    maxArgs: 3,
    fn: ([x, lo, hi]) => {
      if (x === undefined || lo === undefined || hi === undefined) return Number.NaN;
      return Math.min(hi, Math.max(lo, x));
    },
  },
  min: { minArgs: 2, maxArgs: 16, fn: (args) => Math.min(...args) },
  max: { minArgs: 2, maxArgs: 16, fn: (args) => Math.max(...args) },
};

type Token =
  | { type: "number"; value: number }
  | { type: "ident"; value: string }
  | { type: "op"; value: "+" | "-" | "*" | "/" | "^" }
  | { type: "lparen" }
  | { type: "rparen" }
  | { type: "comma" };

type ExprNode =
  | { kind: "number"; value: number }
  | { kind: "var"; name: string }
  | { kind: "unary"; op: "+" | "-"; operand: ExprNode }
  | { kind: "binary"; op: "+" | "-" | "*" | "/" | "^"; left: ExprNode; right: ExprNode }
  | { kind: "call"; name: string; args: ExprNode[] };

type TokenizeResult =
  | { ok: true; tokens: Token[] }
  | { ok: false; error: string };

function tokenize(input: string): TokenizeResult {
  if (input.length === 0 || input.trim().length === 0) {
    return { ok: false, error: "Expression cannot be empty." };
  }
  if (input.length > MAX_EXPR_LENGTH) {
    return { ok: false, error: `Expression exceeds maximum length (${MAX_EXPR_LENGTH}).` };
  }

  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i] ?? "";
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (tokens.length >= MAX_TOKENS) {
      return { ok: false, error: `Expression exceeds maximum token count (${MAX_TOKENS}).` };
    }

    if (/[0-9.]/.test(ch)) {
      let end = i;
      let sawDot = false;
      while (end < input.length) {
        const c = input[end] ?? "";
        if (c === ".") {
          if (sawDot) return { ok: false, error: `Invalid number literal at position ${end}.` };
          sawDot = true;
          end += 1;
        } else if (/[0-9]/.test(c)) {
          end += 1;
        } else {
          break;
        }
      }
      if (input[end] === "e" || input[end] === "E") {
        let expEnd = end + 1;
        if (input[expEnd] === "+" || input[expEnd] === "-") expEnd += 1;
        const digitStart = expEnd;
        while (expEnd < input.length && /[0-9]/.test(input[expEnd] ?? "")) expEnd += 1;
        if (expEnd === digitStart) {
          return { ok: false, error: `Invalid scientific notation at position ${end}.` };
        }
        end = expEnd;
      }
      const rawNum = input.slice(i, end);
      const num = Number(rawNum);
      if (rawNum === "." || !Number.isFinite(num)) {
        return { ok: false, error: `Invalid number literal "${rawNum}".` };
      }
      tokens.push({ type: "number", value: num });
      i = end;
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let end = i + 1;
      while (end < input.length && /[a-zA-Z0-9_]/.test(input[end] ?? "")) end += 1;
      const ident = input.slice(i, end);
      if (FORBIDDEN_KEYS.has(ident)) {
        return { ok: false, error: `Forbidden identifier "${ident}".` };
      }
      tokens.push({ type: "ident", value: ident });
      i = end;
      continue;
    }

    if (ch === "+" || ch === "-" || ch === "*" || ch === "/" || ch === "^") {
      tokens.push({ type: "op", value: ch });
      i += 1;
      continue;
    }
    if (ch === "(") {
      tokens.push({ type: "lparen" });
      i += 1;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "rparen" });
      i += 1;
      continue;
    }
    if (ch === ",") {
      tokens.push({ type: "comma" });
      i += 1;
      continue;
    }

    return { ok: false, error: `Unexpected character "${ch}" at position ${i}.` };
  }

  return { ok: true, tokens };
}

type ParseAstResult =
  | { ok: true; node: ExprNode }
  | { ok: false; error: string };

class ExprParser {
  private readonly tokens: Token[];
  private readonly allowedVars: ReadonlySet<string> | null;
  private pos = 0;

  constructor(tokens: Token[], allowedVars: ReadonlySet<string> | null) {
    this.tokens = tokens;
    this.allowedVars = allowedVars;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token | undefined {
    const token = this.tokens[this.pos];
    this.pos += 1;
    return token;
  }

  parse(): ParseAstResult {
    try {
      const node = this.parseAddSub(0);
      if (this.pos < this.tokens.length) {
        return { ok: false, error: "Unexpected trailing token in expression." };
      }
      return { ok: true, node };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Invalid expression." };
    }
  }

  private checkDepth(depth: number): void {
    if (depth > MAX_DEPTH) {
      throw new Error(`Expression nesting exceeds maximum depth (${MAX_DEPTH}).`);
    }
  }

  private parseAddSub(depth: number): ExprNode {
    this.checkDepth(depth);
    let left = this.parseMulDiv(depth);
    while (true) {
      const token = this.peek();
      if (token?.type === "op" && (token.value === "+" || token.value === "-")) {
        this.consume();
        const right = this.parseMulDiv(depth);
        left = { kind: "binary", op: token.value, left, right };
      } else {
        break;
      }
    }
    return left;
  }

  private parseMulDiv(depth: number): ExprNode {
    this.checkDepth(depth);
    let left = this.parseUnary(depth);
    while (true) {
      const token = this.peek();
      if (token?.type === "op" && (token.value === "*" || token.value === "/")) {
        this.consume();
        const right = this.parseUnary(depth);
        left = { kind: "binary", op: token.value, left, right };
      } else {
        break;
      }
    }
    return left;
  }

  private parseUnary(depth: number): ExprNode {
    this.checkDepth(depth);
    const token = this.peek();
    if (token?.type === "op" && (token.value === "+" || token.value === "-")) {
      this.consume();
      return { kind: "unary", op: token.value, operand: this.parseUnary(depth + 1) };
    }
    return this.parsePower(depth);
  }

  private parsePower(depth: number): ExprNode {
    this.checkDepth(depth);
    const base = this.parsePrimary(depth);
    const token = this.peek();
    if (token?.type === "op" && token.value === "^") {
      this.consume();
      // Right-associative power, allowing unary sign on exponent (e.g. 2^-3, 2^3^2).
      const exponent = this.parseUnary(depth + 1);
      return { kind: "binary", op: "^", left: base, right: exponent };
    }
    return base;
  }

  private parsePrimary(depth: number): ExprNode {
    this.checkDepth(depth);
    const token = this.consume();
    if (!token) {
      throw new Error("Unexpected end of expression.");
    }

    if (token.type === "number") {
      return { kind: "number", value: token.value };
    }

    if (token.type === "lparen") {
      const inner = this.parseAddSub(depth + 1);
      const closing = this.consume();
      if (closing?.type !== "rparen") {
        throw new Error("Missing closing parenthesis.");
      }
      return inner;
    }

    if (token.type === "ident") {
      if (this.peek()?.type === "lparen") {
        if (!Object.hasOwn(FUNCTIONS, token.value)) {
          throw new Error(`Unknown function "${token.value}".`);
        }
        const def = FUNCTIONS[token.value]!;
        this.consume(); // "("
        const args: ExprNode[] = [];
        if (this.peek()?.type === "rparen") {
          this.consume();
        } else {
          while (true) {
            args.push(this.parseAddSub(depth + 1));
            const next = this.peek();
            if (next?.type === "comma") {
              this.consume();
              continue;
            }
            if (next?.type === "rparen") {
              this.consume();
              break;
            }
            throw new Error(`Expected "," or ")" in call to "${token.value}".`);
          }
        }
        if (args.length < def.minArgs || args.length > def.maxArgs) {
          throw new Error(
            `Function "${token.value}" expects ${def.minArgs === def.maxArgs ? def.minArgs : `${def.minArgs}-${def.maxArgs}`} arguments, got ${args.length}.`,
          );
        }
        return { kind: "call", name: token.value, args };
      }

      if (Object.hasOwn(CONSTANTS, token.value)) {
        return { kind: "number", value: CONSTANTS[token.value]! };
      }

      if (this.allowedVars && !this.allowedVars.has(token.value)) {
        throw new Error(`Unknown variable "${token.value}".`);
      }

      return { kind: "var", name: token.value };
    }

    throw new Error("Unexpected token in expression.");
  }
}

function evalNode(node: ExprNode, scope: Readonly<Record<string, number>>): number | null {
  let result: number;
  switch (node.kind) {
    case "number":
      result = node.value;
      break;
    case "var": {
      if (!Object.hasOwn(scope, node.name)) return null;
      const v = scope[node.name];
      if (v === undefined || !Number.isFinite(v)) return null;
      return Object.is(v, -0) ? 0 : v;
    }
    case "unary": {
      const val = evalNode(node.operand, scope);
      if (val === null) return null;
      result = node.op === "-" ? -val : val;
      break;
    }
    case "binary": {
      const left = evalNode(node.left, scope);
      if (left === null) return null;
      const right = evalNode(node.right, scope);
      if (right === null) return null;
      switch (node.op) {
        case "+":
          result = left + right;
          break;
        case "-":
          result = left - right;
          break;
        case "*":
          result = left * right;
          break;
        case "/":
          if (right === 0) return null;
          result = left / right;
          break;
        case "^":
          result = Math.pow(left, right);
          break;
      }
      break;
    }
    case "call": {
      if (!Object.hasOwn(FUNCTIONS, node.name)) return null;
      const def = FUNCTIONS[node.name]!;
      const evaluatedArgs: number[] = [];
      for (const arg of node.args) {
        const v = evalNode(arg, scope);
        if (v === null) return null;
        evaluatedArgs.push(v);
      }
      result = def.fn(evaluatedArgs);
      break;
    }
  }
  if (!Number.isFinite(result)) return null;
  return Object.is(result, -0) ? 0 : result;
}

export interface CompiledExpression {
  evaluate: (scope: Readonly<Record<string, number>>) => number | null;
}

export function compileExpression(
  expr: string,
  allowedVars?: ReadonlySet<string>,
): { ok: true; compiled: CompiledExpression } | { ok: false; error: string } {
  const tokenized = tokenize(expr);
  if (!tokenized.ok) return tokenized;
  const parsed = new ExprParser(tokenized.tokens, allowedVars ?? null).parse();
  if (!parsed.ok) return parsed;
  const ast = parsed.node;
  return {
    ok: true,
    compiled: {
      evaluate: (scope) => evalNode(ast, scope),
    },
  };
}

export function validateExpression(
  expr: string,
  allowedVars: ReadonlySet<string>,
): { ok: true } | { ok: false; error: string } {
  const compiled = compileExpression(expr, allowedVars);
  if (!compiled.ok) return compiled;
  return { ok: true };
}

export function evaluateExpression(
  expr: string,
  scope: Readonly<Record<string, number>>,
): number | null {
  const compiled = compileExpression(expr);
  if (!compiled.ok) return null;
  return compiled.compiled.evaluate(scope);
}

export function substituteFormulaTemplate(
  template: string,
  scope: Readonly<Record<string, number>>,
): string {
  // Only substitute double-brace {{param}} placeholders so LaTeX single-brace arguments
  // (e.g. \frac{1}{N}, \vec{v}, \tilde{p}, \mathrm{x}) are never corrupted.
  return template.replace(
    /\{\{([a-zA-Z_][a-zA-Z0-9_]*)\}\}/g,
    (match, name: string, offset: number, source: string) => {
      if (!Object.hasOwn(scope, name)) return match;
      const val = scope[name];
      if (val === undefined || !Number.isFinite(val)) return match;
      const formatted = formatNumber(Object.is(val, -0) ? 0 : val);
      const before = offset > 0 ? (source[offset - 1] ?? "") : "";
      const after = source[offset + match.length] ?? "";
      if (before === "^" && val < 0) {
        return `{${formatted}}`;
      }
      if (after === "^" && val < 0) {
        return `(${formatted})`;
      }
      return formatted;
    },
  );
}
