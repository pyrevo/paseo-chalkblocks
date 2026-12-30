import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatMathExpression } from "../../plugin/client/lib/math-format.ts";

describe("formatMathExpression", () => {
  it("converts common LaTeX commands, Greek letters, operators, and hat/bar accents to Unicode", () => {
    assert.equal(formatMathExpression("\\hat{y}_i"), "ŷᵢ");
    assert.equal(formatMathExpression("\\frac{1}{N}"), "(1) / (N)");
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
    assert.equal(formatMathExpression("\\frac{\\hat{y}_i}{N}"), "(ŷᵢ) / (N)");
    assert.equal(formatMathExpression("\\frac{1}{\\sqrt{2\\pi}}"), "(1) / (√(2π))");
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
});
