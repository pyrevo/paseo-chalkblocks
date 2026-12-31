import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  evaluateExpression,
  substituteFormulaTemplate,
  validateExpression,
} from "../../plugin/client/lib/expr-eval.ts";
import { formatMathExpression } from "../../plugin/client/lib/math-format.ts";

describe("expr-eval arithmetic, precedence, and built-ins", () => {
  it("evaluates arithmetic precedence, right-associative power, and unary operators", () => {
    assert.equal(evaluateExpression("2 + 3 * 4", {}), 14);
    assert.equal(evaluateExpression("(2 + 3) * 4", {}), 20);
    assert.equal(evaluateExpression("2 ^ 3 ^ 2", {}), 512);
    assert.equal(evaluateExpression("-2 ^ 2", {}), -4);
    assert.equal(evaluateExpression("(-2) ^ 2", {}), 4);
    assert.equal(evaluateExpression("2 ^ -3", {}), 0.125);
    assert.equal(evaluateExpression("--5", {}), 5);
    assert.equal(evaluateExpression("+3", {}), 3);
  });

  it("evaluates the DMR methylation ratio example accurately", () => {
    assert.equal(evaluateExpression("(treated - 50) / (30 - 50)", { treated: 54 }), -0.2);
    assert.equal(evaluateExpression("(treated - 50) / (30 - 50)", { treated: 30 }), 1);
    assert.equal(evaluateExpression("(treated - 50) / (30 - 50)", { treated: 50 }), 0);
  });

  it("supports constants and arity-checked math functions", () => {
    assert.ok(Math.abs((evaluateExpression("pi", {}) ?? 0) - Math.PI) < 1e-12);
    assert.ok(Math.abs((evaluateExpression("e", {}) ?? 0) - Math.E) < 1e-12);
    assert.equal(evaluateExpression("abs(-3)", {}), 3);
    assert.equal(evaluateExpression("sqrt(9)", {}), 3);
    assert.ok(Math.abs((evaluateExpression("log(e)", {}) ?? 0) - 1) < 1e-12);
    assert.equal(evaluateExpression("log10(100)", {}), 2);
    assert.equal(evaluateExpression("exp(0)", {}), 1);
    assert.equal(evaluateExpression("sin(0)", {}), 0);
    assert.equal(evaluateExpression("cos(0)", {}), 1);
    assert.equal(evaluateExpression("tan(0)", {}), 0);
    assert.equal(evaluateExpression("floor(2.9)", {}), 2);
    assert.equal(evaluateExpression("ceil(2.1)", {}), 3);
    assert.equal(evaluateExpression("round(2.6)", {}), 3);
    assert.equal(evaluateExpression("sign(-4)", {}), -1);
    assert.equal(evaluateExpression("min(3, 1, 2)", {}), 1);
    assert.equal(evaluateExpression("max(3, 1, 2)", {}), 3);
    assert.equal(evaluateExpression("pow(2, 5)", {}), 32);
    assert.equal(evaluateExpression("clamp(15, 0, 10)", {}), 10);
  });

  it("returns null on domain singularities and overflows without throwing", () => {
    assert.equal(evaluateExpression("1 / 0", {}), null);
    assert.equal(evaluateExpression("0 / 0", {}), null);
    assert.equal(evaluateExpression("sqrt(-1)", {}), null);
    assert.equal(evaluateExpression("log(0)", {}), null);
    assert.equal(evaluateExpression("log(-2)", {}), null);
    assert.equal(evaluateExpression("10 ^ 1000", {}), null);
  });
});

describe("validateExpression", () => {
  it("accepts valid expressions referencing allowed variables", () => {
    const allowed = new Set(["treated", "healthy", "imrd"]);
    assert.deepEqual(validateExpression("(treated - healthy) / (imrd - healthy)", allowed), {
      ok: true,
    });
  });

  it("rejects unknown vars, wrong arity, prototype keys, syntax errors, and bounds violations", () => {
    const allowed = new Set(["x"]);
    assert.equal(validateExpression("unknown + 1", allowed).ok, false);
    assert.equal(validateExpression("sqrt(1, 2)", allowed).ok, false);
    assert.equal(validateExpression("min(1)", allowed).ok, false);
    assert.equal(validateExpression("clamp(1, 2)", allowed).ok, false);
    assert.equal(validateExpression("", allowed).ok, false);
    assert.equal(validateExpression("   ", allowed).ok, false);
    assert.equal(validateExpression("1 +", allowed).ok, false);
    assert.equal(validateExpression("2 * * 3", allowed).ok, false);
    assert.equal(validateExpression("(1 + 2", allowed).ok, false);
    assert.equal(validateExpression("2x", allowed).ok, false);
    assert.equal(validateExpression("__proto__", new Set(["__proto__"])).ok, false);
    assert.equal(validateExpression("constructor", new Set(["constructor"])).ok, false);
    assert.equal(validateExpression("prototype", new Set(["prototype"])).ok, false);
    assert.equal(validateExpression("1 + ".repeat(70) + "1", allowed).ok, false);
    assert.equal(validateExpression("(".repeat(10) + "1" + ")".repeat(10), allowed).ok, true);
    assert.equal(validateExpression("(".repeat(35) + "1" + ")".repeat(35), allowed).ok, false);
    assert.equal(Object.is(evaluateExpression("x", { x: -0 }), 0), true);
  });
});

describe("substituteFormulaTemplate", () => {
  it("substitutes {{param}} placeholders, handles negatives, and leaves LaTeX single-brace commands untouched", () => {
    assert.equal(
      substituteFormulaTemplate("r = ({{treated}} - 50) / (30 - 50)", { treated: 54 }),
      "r = (54 - 50) / (30 - 50)",
    );
    assert.equal(
      substituteFormulaTemplate("r = \\frac{{{treated}} - 50}{30 - 50}", { treated: 54 }),
      "r = \\frac{54 - 50}{30 - 50}",
    );
    assert.equal(
      formatMathExpression(
        substituteFormulaTemplate("r = \\frac{{{treated}} - 50}{30 - 50}", { treated: 54 }),
      ),
      "r = (54 - 50) / (30 - 50)",
    );
    assert.equal(
      substituteFormulaTemplate("\\frac{1}{N}", { N: 10 }),
      "\\frac{1}{N}",
    );
    assert.equal(
      substituteFormulaTemplate("\\vec{v} + \\tilde{p} + \\mathrm{x}", { v: 1, p: 2, x: 3 }),
      "\\vec{v} + \\tilde{p} + \\mathrm{x}",
    );
    assert.equal(
      substituteFormulaTemplate("\\hat{y} = {{w}} \\cdot x + {{b}}", { y: 9, w: 2, b: 1 }),
      "\\hat{y} = 2 \\cdot x + 1",
    );
    assert.equal(
      formatMathExpression(substituteFormulaTemplate("{{x}}^2", { x: -5 })),
      "(-5)²",
    );
    assert.equal(
      formatMathExpression(substituteFormulaTemplate("10^{{x}}", { x: -5 })),
      "10⁻⁵",
    );
  });
});
