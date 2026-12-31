import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it } from "node:test";
import { parseExplainBlock } from "../../plugin/client/lib/explain-model.ts";
import { detectChalkBlockJson } from "../../plugin/client/lib/json-autodetect.ts";

const BTREE_FIXTURE = readFileSync(
  resolve(import.meta.dirname, "../fixtures/deepseek-btree-explain.json"),
  "utf8",
);

describe("detectChalkBlockJson", () => {
  it("detects the real DeepSeek B-tree explain fixture emitted inside a generic json fence", () => {
    assert.equal(detectChalkBlockJson(BTREE_FIXTURE), "explain");
    assert.equal(parseExplainBlock(BTREE_FIXTURE).ok, true);
  });

  it("detects valid chart (single, multi-series, histogram, heatmap), table, trace, and flow specs", () => {
    assert.equal(
      detectChalkBlockJson(
        JSON.stringify({
          title: "Confusion matrix",
          type: "heatmap",
          matrix: {
            rows: ["Actual 0", "Actual 1"],
            cols: ["Pred 0", "Pred 1"],
            values: [
              [42, 3],
              [5, 38],
            ],
          },
        }),
      ),
      "chart",
    );
    assert.equal(
      detectChalkBlockJson(
        JSON.stringify({
          title: "KPIs",
          type: "metric",
          data: [{ label: "AUC", value: 0.913 }],
        }),
      ),
      "chart",
    );

    assert.equal(
      detectChalkBlockJson(
        JSON.stringify({
          title: "Latency",
          type: "line",
          series: [
            { name: "Scan", data: [{ x: 1, value: 10 }, { x: 2, value: 20 }] },
          ],
        }),
      ),
      "chart",
    );

    assert.equal(
      detectChalkBlockJson(
        JSON.stringify({
          title: "Latency XY",
          type: "line",
          series: [
            { name: "Scan", data: [{ x: 1, y: 10 }, { x: 2, y: 20 }] },
          ],
        }),
      ),
      "chart",
    );

    assert.equal(
      detectChalkBlockJson(
        JSON.stringify({
          title: "Models",
          columns: [{ key: "name", label: "Name" }],
          rows: [{ name: "XGBoost" }],
        }),
      ),
      "table",
    );

    assert.equal(
      detectChalkBlockJson(
        JSON.stringify({
          title: "Loop",
          code: ["x = 1"],
          steps: [{ line: 1, explanation: "Set x", variables: [{ name: "x", value: "1" }] }],
        }),
      ),
      "trace",
    );

    assert.equal(
      detectChalkBlockJson(
        JSON.stringify({
          direction: "horizontal",
          nodes: [{ label: "Query" }, { label: "Row" }],
        }),
      ),
      "flow",
    );

    assert.equal(
      detectChalkBlockJson(
        JSON.stringify({
          nodes: [
            { label: "Query", detail: "id = 1" },
            { label: "Row", detail: "read once" },
          ],
        }),
      ),
      "flow",
    );

    assert.equal(
      detectChalkBlockJson(
        JSON.stringify({
          title: "DMR ratio",
          params: [{ name: "treated", label: "Treated", min: 0, max: 100, default: 54 }],
          outputs: [{ label: "Ratio", expression: "(treated - 50) / (30 - 50)" }],
        }),
      ),
      "interactive",
    );

    assert.equal(
      detectChalkBlockJson(
        JSON.stringify({
          title: "Sigmoid curve",
          params: [{ name: "k", label: "k", min: 0.5, max: 5, default: 1 }],
          plot: {
            xMin: -5,
            xMax: 5,
            curves: [{ name: "σ(x)", expression: "1 / (1 + exp(-k * x))" }],
          },
          outputs: [
            {
              label: "Slope",
              expression: "k / 4",
              thresholds: [{ min: 0.5, label: "Steep", tone: "warning" }],
            },
          ],
        }),
      ),
      "interactive",
    );
  });

  it("returns null for normal JSON, unknown extra keys, ambiguous objects, and invalid JSON", () => {
    assert.equal(
      detectChalkBlockJson(JSON.stringify({ name: "app", version: "1.0.0", scripts: {} })),
      null,
    );
    assert.equal(
      detectChalkBlockJson(
        JSON.stringify({ id: "paseo-chalkblocks", name: "Paseo Chalkblocks", requirements: { paseo: ">=0.23.2" } }),
      ),
      null,
    );
    // Title + summary alone without any explain discriminator
    assert.equal(
      detectChalkBlockJson(JSON.stringify({ title: "Book", summary: "Short blurb" })),
      null,
    );
    // Unknown extra top-level key must fail strict check
    assert.equal(
      detectChalkBlockJson(
        JSON.stringify({
          title: "X",
          summary: "Y",
          takeaways: ["a"],
          unknownField: 123,
        }),
      ),
      null,
    );
    // Plain nodes array without detail/emphasis/direction should not hijack generic graph JSON
    assert.equal(
      detectChalkBlockJson(JSON.stringify({ nodes: [{ label: "A" }, { label: "B" }] })),
      null,
    );
    // Generic JSON with params/outputs and unknown extra keys must not be hijacked
    assert.equal(
      detectChalkBlockJson(
        JSON.stringify({
          title: "Config",
          params: [{ name: "x", label: "X", min: 0, max: 10, default: 1 }],
          outputs: [{ label: "Y", expression: "x" }],
          unknownKey: true,
        }),
      ),
      null,
    );
    assert.equal(detectChalkBlockJson("[1, 2, 3]"), null);
    assert.equal(detectChalkBlockJson('"hello"'), null);
    assert.equal(detectChalkBlockJson("{bad json"), null);
  });
});
