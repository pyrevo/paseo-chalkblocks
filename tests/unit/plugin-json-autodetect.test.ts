import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { detectOpenGhostJson } from "../../plugin/client/lib/json-autodetect.ts";

describe("detectOpenGhostJson", () => {
  it("detects Morpheus's B-tree explain JSON emitted inside a generic json fence", () => {
    const btreeJson = JSON.stringify({
      title: "Anatomia di un B-tree PostgreSQL",
      summary: "Albero bilanciato di pagine da 8 KB.",
      flow: [
        { label: "Root page", detail: "1 pagina" },
        { label: "Internal pages", detail: "separatori" },
        { label: "Leaf pages", detail: "tuple ordinate" },
        { label: "Heap", detail: "tuple della tabella" },
      ],
      takeaways: ["Con 3-4 livelli, un lookup costa 3-4 page read."],
      pitfalls: ["Chiavi casuali causano split sparsi."],
    });
    assert.equal(detectOpenGhostJson(btreeJson), "explain");
  });

  it("detects valid chart (single & multi-series), table, trace, and flow specs", () => {
    assert.equal(
      detectOpenGhostJson(
        JSON.stringify({
          title: "KPIs",
          type: "metric",
          data: [{ label: "AUC", value: 0.913 }],
        }),
      ),
      "chart",
    );

    assert.equal(
      detectOpenGhostJson(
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
      detectOpenGhostJson(
        JSON.stringify({
          title: "Models",
          columns: [{ key: "name", label: "Name" }],
          rows: [{ name: "XGBoost" }],
        }),
      ),
      "table",
    );

    assert.equal(
      detectOpenGhostJson(
        JSON.stringify({
          title: "Loop",
          code: ["x = 1"],
          steps: [{ line: 1, explanation: "Set x", variables: [{ name: "x", value: "1" }] }],
        }),
      ),
      "trace",
    );

    assert.equal(
      detectOpenGhostJson(
        JSON.stringify({
          direction: "horizontal",
          nodes: [{ label: "Query" }, { label: "Row" }],
        }),
      ),
      "flow",
    );

    assert.equal(
      detectOpenGhostJson(
        JSON.stringify({
          nodes: [
            { label: "Query", detail: "id = 1" },
            { label: "Row", detail: "read once" },
          ],
        }),
      ),
      "flow",
    );
  });

  it("returns null for normal JSON, unknown extra keys, ambiguous objects, and invalid JSON", () => {
    assert.equal(
      detectOpenGhostJson(JSON.stringify({ name: "app", version: "1.0.0", scripts: {} })),
      null,
    );
    assert.equal(
      detectOpenGhostJson(
        JSON.stringify({ id: "paseo-openghost", name: "OpenGhost", requirements: { paseo: ">=0.23.2" } }),
      ),
      null,
    );
    // Title + summary alone without any explain discriminator
    assert.equal(
      detectOpenGhostJson(JSON.stringify({ title: "Book", summary: "Short blurb" })),
      null,
    );
    // Unknown extra top-level key must fail strict check
    assert.equal(
      detectOpenGhostJson(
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
      detectOpenGhostJson(JSON.stringify({ nodes: [{ label: "A" }, { label: "B" }] })),
      null,
    );
    assert.equal(detectOpenGhostJson("[1, 2, 3]"), null);
    assert.equal(detectOpenGhostJson('"hello"'), null);
    assert.equal(detectOpenGhostJson("{bad json"), null);
  });
});
