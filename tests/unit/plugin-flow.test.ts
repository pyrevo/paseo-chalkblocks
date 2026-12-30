import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  parseFlowBlock,
  resolveFlowNodeEmphasis,
} from "../../plugin/client/lib/flow-model.ts";

describe("parseFlowBlock", () => {
  it("parses valid flow specs and rejects fewer than 2 nodes or empty labels", () => {
    const valid = parseFlowBlock(
      JSON.stringify({
        title: "B-tree lookup",
        direction: "horizontal",
        nodes: [
          { label: "Query", detail: "customer_id = 4711" },
          { label: "Root", detail: "which range" },
          { label: "Branch", detail: "which page" },
          { label: "Leaf", detail: "pointer to row" },
          { label: "Row", detail: "read once" },
        ],
      }),
    );
    assert.equal(valid.ok, true);
    if (!valid.ok) return;
    assert.equal(valid.value.nodes.length, 5);

    const tooShort = parseFlowBlock(
      JSON.stringify({ nodes: [{ label: "Only one" }] }),
    );
    assert.equal(tooShort.ok, false);

    const blankLabel = parseFlowBlock(
      JSON.stringify({ nodes: [{ label: "   " }, { label: "Row" }] }),
    );
    assert.equal(blankLabel.ok, false);

    const tooLong = parseFlowBlock(
      JSON.stringify({
        nodes: Array.from({ length: 11 }, (_, i) => ({ label: `N${i}` })),
      }),
    );
    assert.equal(tooLong.ok, false);
  });
});

describe("resolveFlowNodeEmphasis", () => {
  it("highlights start and end nodes by default while respecting explicit overrides", () => {
    const nodes = [
      { label: "Query", emphasis: "neutral" as const },
      { label: "Root" },
      { label: "Leaf", emphasis: "warning" as const },
      { label: "Row" },
    ];
    assert.equal(resolveFlowNodeEmphasis(nodes[0]!, 0, 4), "neutral");
    assert.equal(resolveFlowNodeEmphasis(nodes[1]!, 1, 4), "neutral");
    assert.equal(resolveFlowNodeEmphasis(nodes[2]!, 2, 4), "warning");
    assert.equal(resolveFlowNodeEmphasis(nodes[3]!, 3, 4), "accent");
  });
});
