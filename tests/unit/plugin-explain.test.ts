import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseExplainBlock } from "../../plugin/client/lib/explain-model.ts";

describe("parseExplainBlock", () => {
  it("parses complete study cards with formula legend, flow, takeaways, and pitfalls", () => {
    const parsed = parseExplainBlock(
      JSON.stringify({
        title: "Bayes' Theorem",
        summary: "Updates prior beliefs using observed likelihood.",
        intuition: "Re-weight hypotheses by how well they explain the evidence.",
        formula: {
          expression: "P(A|B) = P(B|A) * P(A) / P(B)",
          legend: [
            { symbol: "P(A)", meaning: "Prior probability" },
            { symbol: "P(B|A)", meaning: "Likelihood" },
          ],
        },
        flow: [
          { label: "Prior", detail: "Initial belief" },
          { label: "Evidence", detail: "Observed data" },
          { label: "Posterior", detail: "Updated belief" },
        ],
        takeaways: ["Order of conditioning matters."],
        pitfalls: ["Ignoring base rates (base-rate fallacy)."],
      }),
    );
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(parsed.value.flow?.length, 3);
    assert.equal(parsed.value.formula?.legend?.length, 2);
  });

  it("rejects missing required title or summary", () => {
    assert.equal(parseExplainBlock(JSON.stringify({ title: "Only title" })).ok, false);
    assert.equal(parseExplainBlock(JSON.stringify({ summary: "Only summary" })).ok, false);
  });
});
