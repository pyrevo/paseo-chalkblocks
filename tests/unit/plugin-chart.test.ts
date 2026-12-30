import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeBarLayout,
  computeScatterPoints,
  formatNumber,
  parseChartBlock,
  resolveDeltaTone,
} from "../../plugin/client/lib/chart-math.ts";

describe("parseChartBlock", () => {
  it("parses valid bar, line, scatter, and metric specs", () => {
    for (const type of ["bar", "line", "scatter", "metric"] as const) {
      const raw = JSON.stringify({
        title: `Chart ${type}`,
        subtitle: "Validation split",
        type,
        unit: type === "metric" ? "%" : undefined,
        data: [
          { label: "Baseline", value: 78.5, x: 1, y: 78.5 },
          { label: "XGBoost", value: 89.2, x: 2, y: 89.2, delta: "+10.7%", group: "gbdt" },
        ],
      });
      const result = parseChartBlock(raw);
      assert.equal(result.ok, true, `Expected type "${type}" to parse`);
      if (!result.ok) return;
      assert.equal(result.value.type, type);
      assert.equal(result.value.data.length, 2);
    }
  });

  it("rejects malformed JSON, empty data, unknown types, and non-finite numbers", () => {
    assert.equal(parseChartBlock("{bad json").ok, false);

    const empty = parseChartBlock(
      JSON.stringify({ title: "Empty", type: "bar", data: [] }),
    );
    assert.equal(empty.ok, false);

    const unknownType = parseChartBlock(
      JSON.stringify({
        title: "Unknown",
        type: "pie",
        data: [{ label: "A", value: 1 }],
      }),
    );
    assert.equal(unknownType.ok, false);

    // JSON.parse rejects NaN/Infinity literals; schema also guards JS values like 1e309 -> Infinity
    assert.equal(
      parseChartBlock('{"title":"Inf","type":"bar","data":[{"label":"A","value":1e309}]}').ok,
      false,
    );
  });
});

describe("computeBarLayout", () => {
  it("normalizes positive values and share percentages", () => {
    const parsed = parseChartBlock(
      JSON.stringify({
        title: "Counts",
        type: "bar",
        data: [
          { label: "A", value: 25 },
          { label: "B", value: 75 },
        ],
      }),
    );
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    const layout = computeBarLayout(parsed.value);
    assert.equal(layout.min, 25);
    assert.equal(layout.max, 75);
    assert.equal(layout.total, 100);
    assert.equal(layout.bars[0]?.ratio, 25 / 75);
    assert.equal(layout.bars[0]?.sharePercent, 25);
    assert.equal(layout.bars[1]?.ratio, 1);
    assert.equal(layout.bars[1]?.sharePercent, 75);
  });

  it("handles negative values and all-zero values without NaN", () => {
    const negParsed = parseChartBlock(
      JSON.stringify({
        title: "Residuals",
        type: "bar",
        data: [
          { label: "Low", value: -10 },
          { label: "High", value: 20 },
        ],
      }),
    );
    assert.equal(negParsed.ok, true);
    if (!negParsed.ok) return;
    const negLayout = computeBarLayout(negParsed.value);
    assert.equal(negLayout.min, -10);
    assert.equal(negLayout.max, 20);
    assert.equal(Number.isFinite(negLayout.bars[0]?.ratio), true);
    assert.equal(negLayout.bars[0]?.isNegative, true);
    assert.equal(negLayout.bars[0]?.ratio, 0.5);
    assert.equal(negLayout.bars[1]?.isNegative, false);
    assert.equal(negLayout.bars[1]?.ratio, 1);

    const zeroParsed = parseChartBlock(
      JSON.stringify({
        title: "Zeros",
        type: "bar",
        data: [
          { label: "A", value: 0 },
          { label: "B", value: 0 },
        ],
      }),
    );
    assert.equal(zeroParsed.ok, true);
    if (!zeroParsed.ok) return;
    const zeroLayout = computeBarLayout(zeroParsed.value);
    assert.equal(zeroLayout.bars[0]?.ratio, 0);
    assert.equal(zeroLayout.bars[0]?.sharePercent, 0);
    assert.equal(Number.isNaN(zeroLayout.bars[0]?.sharePercent), false);
  });
});

describe("computeScatterPoints", () => {
  it("maps constant x/y values safely without NaN and computes line segments", () => {
    const constantParsed = parseChartBlock(
      JSON.stringify({
        title: "Flat",
        type: "scatter",
        data: [
          { label: "p1", value: 5, x: 2, y: 5 },
          { label: "p2", value: 5, x: 2, y: 5 },
        ],
      }),
    );
    assert.equal(constantParsed.ok, true);
    if (!constantParsed.ok) return;

    const flat = computeScatterPoints(constantParsed.value, 200, 100, 10);
    assert.equal(flat.points.length, 2);
    assert.equal(Number.isFinite(flat.points[0]?.px), true);
    assert.equal(Number.isFinite(flat.points[0]?.py), true);

    const lineParsed = parseChartBlock(
      JSON.stringify({
        title: "Trend",
        type: "line",
        data: [
          { label: "t0", value: 0, x: 0, y: 0 },
          { label: "t1", value: 10, x: 1, y: 10 },
        ],
      }),
    );
    assert.equal(lineParsed.ok, true);
    if (!lineParsed.ok) return;

    const line = computeScatterPoints(lineParsed.value, 120, 120, 10);
    assert.equal(line.segments.length, 1);
    assert.ok((line.segments[0]?.length ?? 0) > 100);
    assert.equal(Math.round(line.segments[0]?.angleDeg ?? 0), -45);
  });

  it("guards against floating-point span and total overflow without NaN", () => {
    const huge = parseChartBlock(
      JSON.stringify({
        title: "Huge",
        type: "bar",
        data: [
          { label: "A", value: -1e308, x: -1e308, y: -1e308 },
          { label: "B", value: 1e308, x: 1e308, y: 1e308 },
        ],
      }),
    );
    assert.equal(huge.ok, true);
    if (!huge.ok) return;

    const barLayout = computeBarLayout(huge.value);
    assert.equal(barLayout.bars[0]?.sharePercent, 50);
    assert.equal(barLayout.bars[1]?.sharePercent, 50);
    assert.equal(Number.isFinite(barLayout.bars[0]?.ratio), true);

    const scatter = computeScatterPoints(huge.value, 200, 100, 10);
    assert.equal(Number.isFinite(scatter.points[0]?.px), true);
    assert.equal(Number.isFinite(scatter.points[0]?.py), true);
    assert.equal(Number.isFinite(scatter.points[1]?.px), true);
    assert.equal(Number.isFinite(scatter.points[1]?.py), true);
  });
});

describe("formatNumber and resolveDeltaTone", () => {
  it("preserves small data-science values and 3-4 significant digits", () => {
    assert.equal(formatNumber(0.913), "0.913");
    assert.equal(formatNumber(0.909), "0.909");
    assert.equal(formatNumber(0.243), "0.243");
    assert.equal(formatNumber(0.0003), "3.00e-4");
    assert.equal(formatNumber(0.0045), "0.0045");
    assert.equal(formatNumber(42.7), "42.7");
    assert.equal(formatNumber(42), "42");
    assert.equal(formatNumber(0), "0");
  });

  it("adds a space before multi-letter word units while keeping symbols tight", () => {
    assert.equal(formatNumber(0.913, "AUC"), "0.913 AUC");
    assert.equal(formatNumber(0.243, "nats"), "0.243 nats");
    assert.equal(formatNumber(0.021, "pp"), "0.021 pp");
    assert.equal(formatNumber(8.4, "ms"), "8.4 ms");
    assert.equal(formatNumber(42.7, "s"), "42.7s");
    assert.equal(formatNumber(89.2, "%"), "89.2%");
    assert.equal(formatNumber(90, "°"), "90°");
  });

  it("supports explicit deltaTone override and sensible sign fallback", () => {
    const valid = parseChartBlock(
      JSON.stringify({
        title: "KPIs",
        type: "metric",
        data: [
          { label: "Log-Loss", value: 0.243, unit: "nats", delta: "-0.018", deltaTone: "positive" },
          { label: "Latency", value: 42.7, unit: "s", delta: "+6.5s", deltaTone: "negative" },
        ],
      }),
    );
    assert.equal(valid.ok, true);

    const invalid = parseChartBlock(
      JSON.stringify({
        title: "Bad Tone",
        type: "metric",
        data: [{ label: "AUC", value: 0.9, delta: "+0.1", deltaTone: "good" }],
      }),
    );
    assert.equal(invalid.ok, false);

    assert.equal(resolveDeltaTone("-0.018", "positive"), "positive");
    assert.equal(resolveDeltaTone("+6.5s", "negative"), "negative");
    assert.equal(resolveDeltaTone("-0.018"), "negative");
    assert.equal(resolveDeltaTone("−5%"), "negative");
    assert.equal(resolveDeltaTone("+0.041"), "positive");
    assert.equal(resolveDeltaTone("0%"), "neutral");
  });
});
