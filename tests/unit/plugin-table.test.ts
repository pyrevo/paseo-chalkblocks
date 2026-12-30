import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeNumericSummaries,
  filterRows,
  parseTableBlock,
  sortRows,
} from "../../plugin/client/lib/table-engine.ts";

describe("parseTableBlock", () => {
  it("parses valid table specs and rejects duplicate column keys or malformed JSON", () => {
    const valid = parseTableBlock(
      JSON.stringify({
        title: "Experiments",
        columns: [
          { key: "model", label: "Model" },
          { key: "f1", label: "F1", align: "right" },
        ],
        rows: [
          { model: "LogReg", f1: 0.78 },
          { model: "XGBoost", f1: 0.89 },
        ],
      }),
    );
    assert.equal(valid.ok, true);

    assert.equal(parseTableBlock("not json").ok, false);

    const dupCols = parseTableBlock(
      JSON.stringify({
        title: "Dup",
        columns: [
          { key: "a", label: "A" },
          { key: "a", label: "A2" },
        ],
        rows: [],
      }),
    );
    assert.equal(dupCols.ok, false);

    const protoRow = parseTableBlock(
      '{"title":"Proto","columns":[{"key":"a","label":"A"}],"rows":[{"__proto__":{"polluted":true},"a":1}]}',
    );
    assert.equal(protoRow.ok, false);

    const protoCol = parseTableBlock(
      JSON.stringify({
        title: "ProtoCol",
        columns: [{ key: "constructor", label: "Ctor" }],
        rows: [],
      }),
    );
    assert.equal(protoCol.ok, false);
  });
});

describe("filterRows, sortRows, and computeNumericSummaries", () => {
  const columns = [
    { key: "model", label: "Model", align: "left" as const },
    { key: "score", label: "Score", align: "right" as const },
  ];
  const rows = [
    { model: "Beta", score: 10 },
    { model: "Alpha", score: 2 },
    { model: "Gamma", score: null },
    { model: "Delta", score: 20 },
  ];

  it("filters rows case-insensitively across visible columns", () => {
    assert.deepEqual(filterRows(rows, columns, "  alp "), [{ model: "Alpha", score: 2 }]);
    assert.equal(filterRows(rows, columns, "").length, 4);
    assert.deepEqual(filterRows(rows, columns, "20"), [{ model: "Delta", score: 20 }]);
  });

  it("sorts numerically, keeps null last, and does not mutate input array", () => {
    const asc = sortRows(rows, "score", "asc");
    assert.deepEqual(
      asc.map((r) => r.model),
      ["Alpha", "Beta", "Delta", "Gamma"],
    );

    const desc = sortRows(rows, "score", "desc");
    assert.deepEqual(
      desc.map((r) => r.model),
      ["Delta", "Beta", "Alpha", "Gamma"],
    );

    assert.equal(rows[0]?.model, "Beta");
  });

  it("sorts strings case-insensitively and ignores inherited prototype keys", () => {
    const strRows = [
      { model: "beta", score: 1 },
      { model: "Alpha", score: 2 },
      { model: "gamma", score: 3 },
    ];
    assert.deepEqual(
      sortRows(strRows, "model", "asc").map((r) => r.model),
      ["Alpha", "beta", "gamma"],
    );
    assert.deepEqual(filterRows(strRows, [{ key: "toString", label: "TS" }], "native"), []);
  });

  it("computes min, max, unrounded mean, and count for numeric columns including small values", () => {
    const summaries = computeNumericSummaries(rows, columns);
    assert.equal(summaries.length, 1);
    assert.equal(summaries[0]?.key, "score");
    assert.equal(summaries[0]?.count, 3);
    assert.equal(summaries[0]?.min, 2);
    assert.equal(summaries[0]?.max, 20);
    assert.ok(Math.abs((summaries[0]?.mean ?? 0) - 32 / 3) < 1e-9);

    const smallSummaries = computeNumericSummaries(
      [{ score: 0.001 }, { score: 0.002 }],
      [{ key: "score", label: "Score" }],
    );
    assert.ok(Math.abs((smallSummaries[0]?.mean ?? 0) - 0.0015) < 1e-9);
  });
});
