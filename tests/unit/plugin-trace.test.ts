import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  clampStepIndex,
  computeChangedVariableNames,
  parseTraceBlock,
} from "../../plugin/client/lib/trace-engine.ts";

describe("parseTraceBlock", () => {
  it("parses valid trace specs and rejects out-of-range line numbers", () => {
    const valid = parseTraceBlock(
      JSON.stringify({
        title: "Sum Loop",
        language: "python",
        code: ["total = 0", "for x in [1, 2]:", "    total += x"],
        steps: [
          {
            line: 1,
            explanation: "Initialize total",
            variables: [{ name: "total", value: "0", type: "int" }],
            stack: ["<module>"],
          },
          {
            line: 3,
            explanation: "Add 1",
            variables: [{ name: "total", value: "1", type: "int" }],
          },
        ],
      }),
    );
    assert.equal(valid.ok, true);

    const outOfRange = parseTraceBlock(
      JSON.stringify({
        title: "Bad Line",
        code: ["x = 1"],
        steps: [{ line: 2, explanation: "Oops", variables: [] }],
      }),
    );
    assert.equal(outOfRange.ok, false);

    const zeroLine = parseTraceBlock(
      JSON.stringify({
        title: "Zero Line",
        code: ["x = 1"],
        steps: [{ line: 0, explanation: "Oops", variables: [] }],
      }),
    );
    assert.equal(zeroLine.ok, false);
  });
});

describe("trace navigation and change detection", () => {
  it("clamps step indices safely including NaN", () => {
    assert.equal(clampStepIndex(-5, 3), 0);
    assert.equal(clampStepIndex(1, 3), 1);
    assert.equal(clampStepIndex(10, 3), 2);
    assert.equal(clampStepIndex(2, 0), 0);
    assert.equal(clampStepIndex(Number.NaN, 3), 0);
  });

  it("detects changed variables automatically and respects explicit changed: false", () => {
    const steps = [
      {
        line: 1,
        explanation: "Init",
        variables: [
          { name: "total", value: "0" },
          { name: "limit", value: "5" },
        ],
      },
      {
        line: 2,
        explanation: "Add",
        variables: [
          { name: "total", value: "1" },
          { name: "limit", value: "5" },
          { name: "x", value: "1" },
        ],
      },
      {
        line: 2,
        explanation: "Explicit flags",
        variables: [
          { name: "total", value: "1", changed: true },
          { name: "limit", value: "99", changed: false },
        ],
      },
    ];

    assert.deepEqual([...computeChangedVariableNames(steps, 0)], []);
    assert.deepEqual([...computeChangedVariableNames(steps, 1)].sort(), ["total", "x"]);
    assert.deepEqual([...computeChangedVariableNames(steps, 2)], ["total"]);
  });
});
