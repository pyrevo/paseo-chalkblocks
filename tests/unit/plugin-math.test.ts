import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatMathExpression,
  hasCombiningDiacritic,
} from "../../plugin/client/lib/math-format.ts";

describe("formatMathExpression", () => {
  it("converts common LaTeX commands, Greek letters, operators, and hat/bar accents to Unicode", () => {
    assert.equal(formatMathExpression("\\hat{y}_i"), "ŷᵢ");
    assert.equal(formatMathExpression("\\frac{1}{N}"), "1/N");
    assert.equal(formatMathExpression("\\sum \\alpha \\cdot \\beta \\le \\infty"), "∑ α · β ≤ ∞");
    assert.equal(formatMathExpression("\\partial L / \\partial \\theta"), "∂ L / ∂ θ");
    assert.equal(formatMathExpression("w^2 + x_0 \\approx \\mu \\pm \\sigma"), "w² + x₀ ≈ μ ± σ");
    assert.equal(formatMathExpression("\\lambda \\neq 0 \\times \\gamma"), "λ ≠ 0 × γ");
    assert.equal(formatMathExpression("\\nabla f(x) \\ge \\epsilon"), "∇ f(x) ≥ ε");
  });

  it("leaves already-Unicode expressions intact and strips only balanced outer dollar signs", () => {
    const unicode = "L = -(1/N) Σ [ yᵢ · log(ŷᵢ) ]";
    assert.equal(formatMathExpression(unicode), unicode);
    assert.equal(formatMathExpression("$$\\alpha + \\beta$$"), "α + β");
    assert.equal(formatMathExpression("$x^2$"), "x²");
    assert.equal(formatMathExpression("$x$ + $y$"), "$x$ + $y$");
    assert.equal(formatMathExpression("$$a$$ + $$b$$"), "$$a$$ + $$b$$");
    assert.equal(formatMathExpression("$50 - $100$"), "$50 - $100$");
    assert.equal(formatMathExpression("\\$50 and \\$100"), "$50 and $100");
  });

  it("handles commands followed by subscripts, nested frac/sqrt, Greek accents, and preserves snake_case", () => {
    assert.equal(formatMathExpression("\\sum_{i=1}^{n} x_i"), "∑ᵢ₌₁ⁿ xᵢ");
    assert.equal(formatMathExpression("\\beta_0 + \\beta_1 x"), "β₀ + β₁ x");
    assert.equal(formatMathExpression("\\alpha_i \\theta_j \\lambda_0"), "αᵢ θⱼ λ₀");
    assert.equal(formatMathExpression("\\frac{\\hat{y}_i}{N}"), "ŷᵢ/N");
    assert.equal(formatMathExpression("\\frac{1}{\\sqrt{2\\pi}}"), "1/√(2π)");
    assert.equal(formatMathExpression("\\hat{\\theta} + \\bar{\\mu}"), "θ\u0302 + μ\u0304");
    assert.equal(formatMathExpression("X^T w"), "Xᵀ w");
    assert.equal(formatMathExpression("x_12"), "x₁₂");

    for (const ident of [
      "y_true - y_pred",
      "cross_entropy(p, q)",
      "max_iter",
      "train_acc",
      "user_id",
      "mean_error",
    ]) {
      assert.equal(formatMathExpression(ident), ident);
    }
  });

  it("omits redundant parentheses for atomic fractions and preserves precedence for compound ones", () => {
    assert.equal(formatMathExpression("\\frac{a + b}{c}"), "(a + b) / c");
    assert.equal(formatMathExpression("\\frac{1}{1 + e^{-x}}"), "1 / (1 + e⁻ˣ)");
    assert.equal(formatMathExpression("\\frac{y - \\hat{y}}{\\sigma}"), "(y - ŷ) / σ");
    assert.equal(formatMathExpression("\\frac{a + b}{c + d}"), "(a + b) / (c + d)");
    assert.equal(formatMathExpression("\\frac{\\frac{1}{2}}{N}"), "(1/2) / N");
    assert.equal(formatMathExpression("\\frac{-1}{N}"), "(-1) / N");
    assert.equal(formatMathExpression("\\frac{(a + b)}{c}"), "(a + b)/c");
    assert.equal(formatMathExpression("\\frac{\\partial L}{\\partial \\theta}"), "(∂ L) / (∂ θ)");
    assert.equal(formatMathExpression("\\frac{a}{-b}"), "a / (-b)");
    assert.equal(formatMathExpression("\\frac{x^2}{N}"), "x²/N");
    assert.equal(formatMathExpression("\\frac{e^{-x}}{N}"), "e⁻ˣ/N");
    assert.equal(formatMathExpression("\\frac{x_{i+1}}{y_{i-1}}"), "xᵢ₊₁/yᵢ₋₁");
    assert.equal(formatMathExpression("(\\frac{1}{2})^2"), "(1/2)²");
    assert.equal(formatMathExpression("\\sum_{i=1}^{n} \\frac{1}{i}"), "∑ᵢ₌₁ⁿ 1/i");

    // Adjacent fractions and variables keep unambiguous grouping
    assert.equal(formatMathExpression("\\frac{1}{2}\\frac{3}{4}"), "(1/2)(3/4)");
    assert.equal(formatMathExpression("\\frac{1}{2}x"), "(1/2)x");

    // Empty, whitespace-only, and unbalanced operands stay safe
    assert.equal(formatMathExpression("\\frac{}{}"), "\\frac{}{}");
    assert.equal(formatMathExpression("\\frac{ }{ }"), "\\frac{ }{ }");
    assert.equal(formatMathExpression("\\frac{1}{   }"), "\\frac{1}{   }");
    assert.equal(formatMathExpression("\\frac{(a + b}{c}"), "((a + b) / c");
  });

  it("prefers precomposed Unicode accents, normalizes NFD, and detects remaining combining diacritics", () => {
    assert.equal(formatMathExpression("\\hat{a}"), "â");
    assert.equal(formatMathExpression("\\bar{a}"), "ā");
    assert.equal(formatMathExpression("y\u0302"), "ŷ");
    assert.equal(hasCombiningDiacritic(formatMathExpression("\\hat{\\theta}")), true);
    assert.equal(hasCombiningDiacritic(formatMathExpression("\\hat{\\theta}_i")), true);
    assert.equal(hasCombiningDiacritic(formatMathExpression("\\bar{\\mu}")), true);
    assert.equal(hasCombiningDiacritic(formatMathExpression("\\hat{x}")), true);
    assert.equal(hasCombiningDiacritic(formatMathExpression("\\hat{p}")), true);
    assert.equal(hasCombiningDiacritic(formatMathExpression("\\bar{x}")), true);
    assert.equal(hasCombiningDiacritic(formatMathExpression("\\hat{y}_i")), false);
    assert.equal(hasCombiningDiacritic(formatMathExpression("\\hat{a}")), false);
    assert.equal(hasCombiningDiacritic(formatMathExpression("y\u0302")), false);
    assert.equal(hasCombiningDiacritic(formatMathExpression("X^T w")), false);
  });
});
