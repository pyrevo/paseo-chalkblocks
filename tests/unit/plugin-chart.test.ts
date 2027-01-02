import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it } from "node:test";
import {
  computeBarLayout,
  computeConfidenceBandSlices,
  computeDashOffsets,
  computeHeatmapLayout,
  computeMultiSeriesPlot,
  computeNiceTicks,
  computeScatterPoints,
  formatNumber,
  formatBarSelectionDetail,
  formatUncertainty,
  isCompositionalBarLayout,
  parseChartBlock,
  resolveDeltaTone,
  resolveUncertaintyBounds,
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
          { label: "XGBoost", value: 89.2, x: 2, y: 89.2, delta: "+10.7%", deltaTone: "positive", group: "gbdt" },
        ],
      });
      const result = parseChartBlock(raw);
      assert.equal(result.ok, true, `Expected type "${type}" to parse`);
      if (!result.ok) return;
      assert.equal(result.value.type, type);
      assert.equal(result.value.data?.length, 2);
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

    const toneParsed = parseChartBlock(
      JSON.stringify({
        title: "Delta Bars",
        type: "bar",
        data: [{ label: "Loss", value: 0.24, delta: "-0.02", deltaTone: "positive" }],
      }),
    );
    assert.equal(toneParsed.ok, true);
    if (!toneParsed.ok) return;
    assert.equal(computeBarLayout(toneParsed.value).bars[0]?.deltaTone, "positive");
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

describe("multi-series charts and nice axis ticks", () => {
  it("parses multi-series line specs and rejects bar/metric without data", () => {
    const multi = parseChartBlock(
      JSON.stringify({
        title: "Lookup latency",
        type: "line",
        xLabel: "Rows, thousands",
        yLabel: "Milliseconds",
        series: [
          {
            name: "Full scan",
            color: "accent",
            data: [
              { x: 10, value: 5 },
              { x: 500, value: 240 },
              { x: 1000, value: 480 },
            ],
          },
          {
            name: "With an index",
            color: "warning",
            data: [
              { x: 10, value: 2 },
              { x: 500, value: 3 },
              { x: 1000, value: 3 },
            ],
          },
        ],
      }),
    );
    assert.equal(multi.ok, true);

    const barWithoutData = parseChartBlock(
      JSON.stringify({
        title: "Bad bar",
        type: "bar",
        series: [{ name: "S1", data: [{ value: 1 }] }],
      }),
    );
    assert.equal(barWithoutData.ok, false);

    const neither = parseChartBlock(JSON.stringify({ title: "Empty", type: "line" }));
    assert.equal(neither.ok, false);

    const duplicateSeries = parseChartBlock(
      JSON.stringify({
        title: "Dup series",
        type: "line",
        series: [
          { name: "A", data: [{ value: 1 }] },
          { name: "A", data: [{ value: 2 }] },
        ],
      }),
    );
    assert.equal(duplicateSeries.ok, false);

    const bothDataAndSeries = parseChartBlock(
      JSON.stringify({
        title: "Both",
        type: "line",
        data: [{ label: "x", value: 1 }],
        series: [{ name: "S1", data: [{ value: 1 }] }],
      }),
    );
    assert.equal(bothDataAndSeries.ok, false);
  });

  it("computes clean nice ticks across normal, flat, tiny, high-offset, and extreme ranges", () => {
    assert.deepEqual(computeNiceTicks(0, 480, 6), [0, 100, 200, 300, 400, 500]);

    const flat = computeNiceTicks(5, 5, 5);
    assert.ok(flat.length >= 2);
    assert.ok(flat.every((v) => Number.isFinite(v)));

    const tiny = computeNiceTicks(0, 0.004, 5);
    assert.equal(tiny[0], 0);
    assert.ok((tiny[tiny.length - 1] ?? 0) >= 0.004);
    assert.ok(tiny.length <= 12);

    const highOffset = computeNiceTicks(1e12, 1e12 + 5, 5);
    assert.equal(new Set(highOffset).size, highOffset.length);
    assert.ok((highOffset[0] ?? Infinity) <= 1e12);
    assert.ok((highOffset[highOffset.length - 1] ?? -Infinity) >= 1e12 + 5);

    const twelveCount = computeNiceTicks(574.5, 2704.76, 12);
    assert.ok((twelveCount[0] ?? Infinity) <= 574.5);
    assert.ok((twelveCount[twelveCount.length - 1] ?? -Infinity) >= 2704.76);

    const extreme = computeNiceTicks(-1e308, 1e308, 5);
    assert.ok(extreme.length >= 2);
    assert.ok(extreme.every((v) => Number.isFinite(v)));
  });

  it("keeps xTicks inside [xMin, xMax] for >6 X values and thins clustered ticks", () => {
    const denseParsed = parseChartBlock(
      JSON.stringify({
        title: "Dense X",
        type: "line",
        data: [10, 20, 35, 50, 65, 80, 95].map((x) => ({ label: String(x), x, value: x })),
      }),
    );
    assert.equal(denseParsed.ok, true);
    if (!denseParsed.ok) return;

    const densePlot = computeMultiSeriesPlot(denseParsed.value, 360, 200);
    for (const tick of densePlot.xTicks) {
      assert.ok(
        tick >= densePlot.xMin && tick <= densePlot.xMax,
        `Expected tick ${tick} inside [${densePlot.xMin}, ${densePlot.xMax}]`,
      );
    }

    const clusteredParsed = parseChartBlock(
      JSON.stringify({
        title: "Clustered X",
        type: "line",
        data: [10, 11, 12, 1000].map((x) => ({ label: String(x), x, value: x })),
      }),
    );
    assert.equal(clusteredParsed.ok, true);
    if (!clusteredParsed.ok) return;

    const clusteredPlot = computeMultiSeriesPlot(clusteredParsed.value, 290, 190);
    assert.ok(clusteredPlot.xTicks.length < 4, "Expected clustered X ticks to be thinned");
  });

  it("maps multiple series onto shared nice Y-ticks with end labels", () => {
    const parsed = parseChartBlock(
      JSON.stringify({
        title: "Index speedup",
        type: "line",
        xLabel: "Rows, thousands",
        yLabel: "Milliseconds",
        series: [
          {
            name: "Full scan",
            color: "accent",
            data: [
              { x: 10, value: 5 },
              { x: 1000, value: 480 },
            ],
          },
          {
            name: "With an index",
            color: "warning",
            data: [
              { x: 10, value: 2 },
              { x: 1000, value: 3 },
            ],
          },
        ],
      }),
    );
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    const plot = computeMultiSeriesPlot(parsed.value, 360, 200);
    assert.equal(plot.series.length, 2);
    assert.equal(plot.yTicks[0], 0);
    assert.equal(plot.yTicks[plot.yTicks.length - 1], 500);
    assert.equal(plot.series[0]?.endLabel, "480");
    assert.equal(plot.series[1]?.endLabel, "3");
    assert.equal(plot.series[0]?.segments.length, 1);
    assert.ok((plot.series[0]?.endPoint?.py ?? 999) < (plot.series[1]?.endPoint?.py ?? 0));
  });

  it("accepts { x, y } points without value and normalizes value = value ?? y", () => {
    const multiXY = parseChartBlock(
      JSON.stringify({
        title: "Lookup latency by table size",
        type: "line",
        xLabel: "Rows",
        yLabel: "ms",
        series: [
          {
            name: "Full scan",
            data: [
              { x: 10, y: 0 },
              { x: 1000, y: 480 },
            ],
          },
          {
            name: "With index",
            data: [
              { x: 10, y: 2 },
              { x: 1000, y: 3 },
            ],
          },
        ],
      }),
    );
    assert.equal(multiXY.ok, true);
    if (!multiXY.ok) return;
    assert.equal(multiXY.value.series?.[0]?.data[0]?.value, 0);
    assert.equal(multiXY.value.series?.[0]?.data[1]?.value, 480);
    const plot = computeMultiSeriesPlot(multiXY.value, 360, 200);
    assert.equal(plot.series[0]?.endLabel, "480");
    assert.equal(plot.series[1]?.endLabel, "3");

    const singleXY = parseChartBlock(
      JSON.stringify({
        title: "Single series XY",
        type: "scatter",
        data: [
          { label: "10k", x: 10, y: 5 },
          { label: "zero-val", x: 20, value: 0, y: 5 },
        ],
      }),
    );
    assert.equal(singleXY.ok, true);
    if (!singleXY.ok) return;
    assert.equal(singleXY.value.data?.[0]?.value, 5);
    assert.equal(singleXY.value.data?.[1]?.value, 0);
    assert.equal(singleXY.value.data?.[1]?.y, 5);

    const singlePlot = computeMultiSeriesPlot(singleXY.value, 360, 200);
    assert.equal(singlePlot.series[0]?.endLabel, "0");

    // Non-coordinate charts also normalize { label, y } -> value
    for (const type of ["bar", "metric", "histogram"] as const) {
      const normalized = parseChartBlock(
        JSON.stringify({ title: `T ${type}`, type, data: [{ label: "A", y: 10 }] }),
      );
      assert.equal(normalized.ok, true);
      if (normalized.ok) {
        assert.equal(normalized.value.data?.[0]?.value, 10);
      }
    }

    const missingBothSeries = parseChartBlock(
      JSON.stringify({
        title: "Missing both series",
        type: "line",
        series: [{ name: "S1", data: [{ x: 10 }] }],
      }),
    );
    assert.equal(missingBothSeries.ok, false);

    const missingBothData = parseChartBlock(
      JSON.stringify({
        title: "Missing both data",
        type: "scatter",
        data: [{ label: "A", x: 10 }],
      }),
    );
    assert.equal(missingBothData.ok, false);

    assert.equal(
      parseChartBlock(JSON.stringify({ title: "Null y", type: "line", series: [{ name: "S1", data: [{ x: 10, y: null }] }] })).ok,
      false,
    );
    assert.equal(
      parseChartBlock(JSON.stringify({ title: "Null val", type: "scatter", data: [{ label: "A", value: null, y: 5 }] })).ok,
      false,
    );
    assert.equal(
      parseChartBlock('{"title":"Inf y","type":"line","series":[{"name":"S1","data":[{"x":10,"y":1e309}]}]}').ok,
      false,
    );
    assert.equal(
      parseChartBlock('{"title":"NegInf y","type":"line","series":[{"name":"S1","data":[{"x":10,"y":-1e309}]}]}').ok,
      false,
    );
  });
});

describe("histogram and heatmap charts", () => {
  it("parses valid histogram and heatmap specs and rejects mismatched matrix dimensions", () => {
    const hist = parseChartBlock(
      JSON.stringify({
        title: "Residual distribution",
        type: "histogram",
        xLabel: "Residual bin",
        yLabel: "Count",
        data: [
          { label: "-0.2..-0.1", value: 4 },
          { label: "-0.1..0.0", value: 18 },
          { label: "0.0..0.1", value: 21 },
          { label: "0.1..0.2", value: 6 },
        ],
      }),
    );
    assert.equal(hist.ok, true);

    const heatmap = parseChartBlock(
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
    );
    assert.equal(heatmap.ok, true);

    const badMatrixCols = parseChartBlock(
      JSON.stringify({
        title: "Bad cols",
        type: "heatmap",
        matrix: {
          rows: ["R1", "R2"],
          cols: ["C1", "C2"],
          values: [[1], [2]],
        },
      }),
    );
    assert.equal(badMatrixCols.ok, false);

    const heatmapWithoutMatrix = parseChartBlock(
      JSON.stringify({
        title: "Missing matrix",
        type: "heatmap",
        data: [{ label: "A", value: 1 }],
      }),
    );
    assert.equal(heatmapWithoutMatrix.ok, false);

    const barWithMatrix = parseChartBlock(
      JSON.stringify({
        title: "Bar with matrix",
        type: "bar",
        matrix: { rows: ["R1"], cols: ["C1"], values: [[1]] },
      }),
    );
    assert.equal(barWithMatrix.ok, false);

    const mismatchedRows = parseChartBlock(
      JSON.stringify({
        title: "Bad rows",
        type: "heatmap",
        matrix: { rows: ["R1", "R2"], cols: ["C1"], values: [[1]] },
      }),
    );
    assert.equal(mismatchedRows.ok, false);

    const emptyMatrix = parseChartBlock(
      JSON.stringify({
        title: "Empty matrix",
        type: "heatmap",
        matrix: { rows: [], cols: [], values: [] },
      }),
    );
    assert.equal(emptyMatrix.ok, false);

    const tooWideMatrix = parseChartBlock(
      JSON.stringify({
        title: "Too wide",
        type: "heatmap",
        matrix: {
          rows: ["R1"],
          cols: Array.from({ length: 17 }, (_, i) => `C${i}`),
          values: [Array.from({ length: 17 }, () => 1)],
        },
      }),
    );
    assert.equal(tooWideMatrix.ok, false);

    const nonFiniteMatrix = parseChartBlock(
      '{"title":"Inf matrix","type":"heatmap","matrix":{"rows":["R1"],"cols":["C1"],"values":[[1e309]]}}',
    );
    assert.equal(nonFiniteMatrix.ok, false);

    const histWithSeries = parseChartBlock(
      JSON.stringify({
        title: "Bad hist series",
        type: "histogram",
        series: [{ name: "S1", data: [{ value: 1 }] }],
      }),
    );
    assert.equal(histWithSeries.ok, false);

    const histWithMatrix = parseChartBlock(
      JSON.stringify({
        title: "Bad hist matrix",
        type: "histogram",
        matrix: { rows: ["R1"], cols: ["C1"], values: [[1]] },
      }),
    );
    assert.equal(histWithMatrix.ok, false);

    const histMissingData = parseChartBlock(
      JSON.stringify({ title: "Hist no data", type: "histogram" }),
    );
    assert.equal(histMissingData.ok, false);
  });

  it("computes sequential, all-negative, diverging, and empty heatmap layouts safely without NaN", () => {
    const corrParsed = parseChartBlock(
      JSON.stringify({
        title: "Feature correlations",
        type: "heatmap",
        matrix: {
          rows: ["A", "B"],
          cols: ["A", "B"],
          values: [
            [1, -0.8],
            [-0.8, 1],
          ],
        },
      }),
    );
    assert.equal(corrParsed.ok, true);
    if (!corrParsed.ok) return;

    const corr = computeHeatmapLayout(corrParsed.value);
    assert.equal(corr.isDiverging, true);
    assert.equal(corr.min, -0.8);
    assert.equal(corr.max, 1);
    assert.equal(corr.cells[0]?.[0]?.intensity, 1);
    assert.equal(corr.cells[0]?.[0]?.isNegative, false);
    assert.equal(corr.cells[0]?.[1]?.intensity, 0.8);
    assert.equal(corr.cells[0]?.[1]?.isNegative, true);

    const allNegParsed = parseChartBlock(
      JSON.stringify({
        title: "Log-likelihoods",
        type: "heatmap",
        matrix: {
          rows: ["M1", "M2"],
          cols: ["Fold1", "Fold2"],
          values: [
            [-10, -5],
            [-2, -1],
          ],
        },
      }),
    );
    assert.equal(allNegParsed.ok, true);
    if (!allNegParsed.ok) return;

    const allNeg = computeHeatmapLayout(allNegParsed.value);
    assert.equal(allNeg.isDiverging, false);
    assert.equal(allNeg.cells[0]?.[0]?.intensity, 0);
    assert.equal(allNeg.cells[1]?.[1]?.intensity, 1);
    assert.equal(allNeg.cells[0]?.[0]?.isNegative, true);

    const flatParsed = parseChartBlock(
      JSON.stringify({
        title: "All zeros",
        type: "heatmap",
        matrix: {
          rows: ["R1"],
          cols: ["C1", "C2"],
          values: [[0, 0]],
        },
      }),
    );
    assert.equal(flatParsed.ok, true);
    if (!flatParsed.ok) return;

    const flat = computeHeatmapLayout(flatParsed.value);
    assert.equal(flat.isDiverging, false);
    assert.equal(flat.cells[0]?.[0]?.intensity, 0);
    assert.equal(Number.isNaN(flat.cells[0]?.[0]?.intensity), false);

    // Direct call bypassing Zod with empty/non-finite values must stay safe
    const directEmpty = computeHeatmapLayout({
      title: "Direct empty",
      type: "heatmap",
      matrix: { rows: ["R1"], cols: ["C1"], values: [] },
    });
    assert.equal(Number.isFinite(directEmpty.min), true);
    assert.equal(Number.isFinite(directEmpty.max), true);

    const directNonFinite = computeHeatmapLayout({
      title: "Direct NaN",
      type: "heatmap",
      matrix: { rows: ["R1"], cols: ["C1"], values: [[Number.NaN]] },
    });
    assert.equal(Number.isFinite(directNonFinite.min), true);
    assert.equal(Number.isFinite(directNonFinite.max), true);
    assert.deepEqual(directNonFinite.cells, []);

    const directMixed = computeHeatmapLayout({
      title: "Direct mixed",
      type: "heatmap",
      matrix: { rows: ["R1"], cols: ["C1", "C2"], values: [[Number.NaN, 2]] },
    });
    assert.equal(directMixed.cells[0]?.[0]?.value, 0);
    assert.equal(Number.isFinite(directMixed.cells[0]?.[0]?.intensity ?? Number.NaN), true);
  });
});

describe("reference lines, scatter annotations, and volcano preset", () => {
  it("validates referenceLines on line/scatter and enforces caps, types, and finite values", () => {
    const valid = parseChartBlock(
      JSON.stringify({
        title: "Thresholds",
        type: "scatter",
        series: [
          {
            name: "Hits",
            data: [
              { x: -2, y: 0.5 },
              { x: 2, y: 4 },
            ],
          },
        ],
        referenceLines: [
          { axis: "x", value: 1, label: "FC = 1", tone: "warning", style: "dashed" },
          { axis: "y", value: 1.301 },
        ],
      }),
    );
    assert.equal(valid.ok, true);

    const lineChart = parseChartBlock(
      JSON.stringify({
        title: "QC Line",
        type: "line",
        data: [
          { label: "t0", x: 0, value: 1 },
          { label: "t1", x: 1, value: 3 },
        ],
        referenceLines: [{ axis: "y", value: 2, style: "solid", tone: "success" }],
      }),
    );
    assert.equal(lineChart.ok, true);

    for (const type of ["bar", "histogram", "metric"] as const) {
      const rejected = parseChartBlock(
        JSON.stringify({
          title: `Bad ${type}`,
          type,
          data: [{ label: "A", value: 1 }],
          referenceLines: [{ axis: "y", value: 1 }],
        }),
      );
      assert.equal(rejected.ok, false, `Expected referenceLines rejected on "${type}"`);
    }

    const heatmapRejected = parseChartBlock(
      JSON.stringify({
        title: "Bad heatmap",
        type: "heatmap",
        matrix: { rows: ["R1"], cols: ["C1"], values: [[1]] },
        referenceLines: [{ axis: "y", value: 1 }],
      }),
    );
    assert.equal(heatmapRejected.ok, false);

    // Adversarial: 100 reference lines rejected
    const hundred = parseChartBlock(
      JSON.stringify({
        title: "Too many",
        type: "line",
        data: [
          { label: "a", x: 0, value: 0 },
          { label: "b", x: 1, value: 1 },
        ],
        referenceLines: Array.from({ length: 100 }, (_, i) => ({ axis: "x", value: i / 100 })),
      }),
    );
    assert.equal(hundred.ok, false);

    // Non-finite value rejected
    assert.equal(
      parseChartBlock(
        '{"title":"Inf ref","type":"line","data":[{"label":"a","x":0,"value":0}],"referenceLines":[{"axis":"y","value":1e309}]}',
      ).ok,
      false,
    );

    // Overlong label (>60 chars) rejected
    const longLabel = parseChartBlock(
      JSON.stringify({
        title: "Long label",
        type: "line",
        data: [{ label: "a", x: 0, value: 0 }],
        referenceLines: [{ axis: "y", value: 0, label: "x".repeat(61) }],
      }),
    );
    assert.equal(longLabel.ok, false);
  });

  it("omits out-of-domain lines without expanding axes and applies tone/style defaults", () => {
    const parsed = parseChartBlock(
      JSON.stringify({
        title: "Domain guard",
        type: "scatter",
        series: [
          {
            name: "S1",
            data: [
              { x: 0, y: 0 },
              { x: 10, y: 10 },
            ],
          },
        ],
        referenceLines: [
          { axis: "x", value: 5, label: "Mid" },
          { axis: "x", value: -50, label: "Too low" },
          { axis: "x", value: 50, label: "Too high" },
          { axis: "y", value: -10, label: "Below" },
          { axis: "y", value: 999, label: "Above" },
        ],
      }),
    );
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    const plot = computeMultiSeriesPlot(parsed.value, 360, 200);
    assert.equal(plot.xMin, 0);
    assert.equal(plot.xMax, 10);
    assert.equal(plot.yMin, 0);
    assert.equal(plot.yMax, 10);
    assert.equal(plot.referenceLines.length, 1);
    assert.equal(plot.referenceLines[0]?.tone, "neutral");
    assert.equal(plot.referenceLines[0]?.style, "dashed");
    assert.equal(plot.referenceLines[0]?.label?.text, "Mid");
  });

  it("clamps and flips labels at all four edges, with long Unicode/CJK text and duplicates", () => {
    const unicodeLabel = "αβγ-阈值线-🚀-threshold-label-extreme-edge-case-test-value-60!";
    assert.equal(unicodeLabel.length <= 60, true);

    const parsed = parseChartBlock(
      JSON.stringify({
        title: "Edge clamping",
        type: "scatter",
        series: [
          {
            name: "S1",
            data: [
              { x: 0, y: 0 },
              { x: 10, y: 10 },
            ],
          },
        ],
        referenceLines: [
          { axis: "x", value: 0, label: unicodeLabel, tone: "warning" },
          { axis: "x", value: 10, label: unicodeLabel, tone: "warning" },
          { axis: "x", value: 10, label: "dup-right", tone: "accent" },
          { axis: "y", value: 0, label: unicodeLabel, tone: "danger" },
          { axis: "y", value: 10, label: unicodeLabel, tone: "danger" },
          { axis: "y", value: 10, label: "dup-top", tone: "success" },
        ],
      }),
    );
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    for (const width of [220, 360, 520]) {
      const height = 200;
      const plot = computeMultiSeriesPlot(parsed.value, width, height);
      const leftBound = plot.padding.left;
      const rightBound = width - plot.padding.right;
      const topBound = plot.padding.top;
      const bottomBound = height - plot.padding.bottom;

      assert.equal(plot.referenceLines.length, 6);
      for (const line of plot.referenceLines) {
        const lbl = line.label;
        assert.ok(lbl, "Expected label on edge reference line");
        assert.ok(lbl.left >= leftBound - 1e-6, `left ${lbl.left} < ${leftBound} at w=${width}`);
        assert.ok(
          lbl.left + lbl.maxWidth <= rightBound + 1e-6,
          `right ${lbl.left + lbl.maxWidth} > ${rightBound} at w=${width}`,
        );
        assert.ok(lbl.top >= topBound - 1e-6, `top ${lbl.top} < ${topBound} at w=${width}`);
        assert.ok(
          lbl.top + 14 <= bottomBound + 1e-6,
          `bottom ${lbl.top + 14} > ${bottomBound} at w=${width}`,
        );
      }
      // Vertical line at xMax must flip its label left-aligned away from right edge
      const rightEdgeLine = plot.referenceLines[1];
      assert.equal(rightEdgeLine?.label?.align, "right");
      // Horizontal line at yMax must flip below top edge without crossing topBound
      const topEdgeLine = plot.referenceLines[4];
      assert.ok((topEdgeLine?.label?.top ?? -1) >= topBound);
    }
  });

  it("defensively caps referenceLines and ignores non-finite values when bypassing Zod", () => {
    const plot = computeMultiSeriesPlot(
      {
        title: "Bypass",
        type: "scatter",
        series: [
          {
            name: "S1",
            data: [
              { x: 0, value: 0 },
              { x: 10, value: 10 },
            ],
          },
        ],
        referenceLines: [
          { axis: "y", value: Number.NaN },
          ...Array.from({ length: 12 }, (_, i) => ({ axis: "x" as const, value: i })),
        ],
      },
      360,
      200,
    );
    assert.ok(plot.referenceLines.length <= 6);
    assert.ok(plot.referenceLines.every((l) => Number.isFinite(l.value) && Number.isFinite(l.positionPx)));
  });

  it("caps scatter point annotations at 12, keeps all points, and skips single-series spec.data scatter", () => {
    const many = parseChartBlock(
      JSON.stringify({
        title: "Many labels",
        type: "scatter",
        series: [
          {
            name: "Hits",
            data: Array.from({ length: 20 }, (_, i) => ({
              x: i,
              y: i % 5,
              label: `G${i}`,
            })),
          },
        ],
      }),
    );
    assert.equal(many.ok, true);
    if (!many.ok) return;

    const plot = computeMultiSeriesPlot(many.value, 320, 200);
    assert.equal(plot.series[0]?.points.length, 20);
    assert.equal(plot.annotations.length, 12);
    const leftBound = plot.padding.left;
    const rightBound = 320 - plot.padding.right;
    const topBound = plot.padding.top;
    const bottomBound = 200 - plot.padding.bottom;
    for (const ann of plot.annotations) {
      assert.ok(ann.left >= leftBound - 1e-6);
      assert.ok(ann.left + ann.maxWidth <= rightBound + 1e-6);
      assert.ok(ann.top >= topBound - 1e-6);
      assert.ok(ann.top + 14 <= bottomBound + 1e-6);
    }

    const legacySingle = parseChartBlock(
      JSON.stringify({
        title: "Legacy scatter",
        type: "scatter",
        data: [
          { label: "p1", x: 1, value: 2 },
          { label: "p2", x: 2, value: 4 },
        ],
      }),
    );
    assert.equal(legacySingle.ok, true);
    if (!legacySingle.ok) return;
    const legacyPlot = computeMultiSeriesPlot(legacySingle.value, 360, 200);
    assert.deepEqual(legacyPlot.annotations, []);
    assert.deepEqual(legacyPlot.referenceLines, []);
  });

  it("computes bounded dash offsets safely", () => {
    assert.deepEqual(computeDashOffsets(0), []);
    assert.deepEqual(computeDashOffsets(-10), []);
    assert.deepEqual(computeDashOffsets(Number.NaN), []);
    assert.deepEqual(computeDashOffsets(Number.POSITIVE_INFINITY), []);

    const normal = computeDashOffsets(20, 5, 4);
    assert.deepEqual(normal, [
      { offset: 0, length: 5 },
      { offset: 9, length: 5 },
      { offset: 18, length: 2 },
    ]);

    const huge = computeDashOffsets(100000, 5, 4);
    assert.ok(huge.length <= 200);
    assert.ok((huge[0]?.length ?? 0) > 5, "Expected dash length to scale proportionally with stride");
  });

  it("prevents ping-pong overlaps on duplicate y ref lines and crowded scatter annotations", () => {
    const dupY = parseChartBlock(
      JSON.stringify({
        title: "Dup Y refs",
        type: "scatter",
        series: [{ name: "S1", data: [{ x: 0, y: 0 }, { x: 10, y: 10 }] }],
        referenceLines: [
          { axis: "y", value: 0.5, label: "L1" },
          { axis: "y", value: 0.5, label: "L2" },
          { axis: "y", value: 0.5, label: "L3" },
        ],
      }),
    );
    assert.equal(dupY.ok, true);
    if (!dupY.ok) return;
    const dupPlot = computeMultiSeriesPlot(dupY.value, 360, 200);
    const tops = dupPlot.referenceLines.map((l) => l.label?.top);
    assert.equal(new Set(tops).size, 3, `Expected 3 distinct y-ref label rows, got ${JSON.stringify(tops)}`);

    const crowded = parseChartBlock(
      JSON.stringify({
        title: "Crowded points",
        type: "scatter",
        series: [
          {
            name: "Cluster",
            data: [
              { x: 0, y: 0 },
              { x: 10, y: 10 },
              ...Array.from({ length: 8 }, (_, i) => ({ x: 8, y: 4.9, label: `G${i}` })),
            ],
          },
        ],
      }),
    );
    assert.equal(crowded.ok, true);
    if (!crowded.ok) return;
    const crowdPlot = computeMultiSeriesPlot(crowded.value, 360, 200);
    const annTops = crowdPlot.annotations.map((a) => a.top);
    assert.equal(
      new Set(annTops).size,
      8,
      `Expected 8 distinct annotation rows without ping-pong, got ${JSON.stringify(annTops)}`,
    );

    // All-out-of-domain referenceLines must not shrink padding.right and clip endLabel
    const allOut = parseChartBlock(
      JSON.stringify({
        title: "All out",
        type: "scatter",
        series: [{ name: "S1", data: [{ x: 0, y: 0 }, { x: 10, y: 10 }] }],
        referenceLines: [{ axis: "y", value: 999, label: "Out" }],
      }),
    );
    assert.equal(allOut.ok, true);
    if (!allOut.ok) return;
    const outPlot = computeMultiSeriesPlot(allOut.value, 360, 200);
    assert.equal(outPlot.referenceLines.length, 0);
    assert.ok(outPlot.padding.right >= 52, `Expected full right padding when all ref lines omitted, got ${outPlot.padding.right}`);

    // Empty referenceLines array rejected on non-coordinate charts
    const emptyRefBar = parseChartBlock(
      JSON.stringify({
        title: "Empty ref bar",
        type: "bar",
        data: [{ label: "A", value: 1 }],
        referenceLines: [],
      }),
    );
    assert.equal(emptyRefBar.ok, false);
  });

  it("parses and lays out the canonical volcano-chart.json fixture cleanly across widths", () => {
    const fixturePath = resolve(import.meta.dirname, "../fixtures/volcano-chart.json");
    const raw = readFileSync(fixturePath, "utf8");
    const parsed = parseChartBlock(raw);
    assert.equal(parsed.ok, true, parsed.ok ? undefined : parsed.error);
    if (!parsed.ok) return;

    assert.equal(parsed.value.type, "scatter");
    assert.equal(parsed.value.series?.length, 3);
    assert.equal(parsed.value.referenceLines?.length, 3);

    for (const [width, height] of [
      [220, 190],
      [260, 190],
      [360, 230],
      [480, 230],
    ] as const) {
      const plot = computeMultiSeriesPlot(parsed.value, width, height);
      assert.equal(plot.referenceLines.length, 3);
      assert.equal(plot.annotations.length, 6);
      for (const ann of plot.annotations) {
        assert.ok(ann.left >= plot.padding.left - 1e-6);
        assert.ok(ann.left + ann.maxWidth <= width - plot.padding.right + 1e-6);
        assert.ok(ann.top >= plot.padding.top - 1e-6);
        assert.ok(ann.top + 15 <= height - plot.padding.bottom + 1e-6);
        const dot = plot.series[ann.seriesIndex]?.points[ann.pointIndex];
        assert.ok(dot, "Expected matching dot for annotation");
        assert.ok(
          Math.abs(ann.top - dot.py) <= 40,
          `Expected "${ann.text}" near its dot at ${width}x${height}, got dy=${(ann.top - dot.py).toFixed(1)}`,
        );
      }
    }
  });
});

describe("error bars and confidence bands", () => {
  it("validates symmetric error and paired asymmetric ciLow/ciHigh while rejecting invalid combinations", () => {
    const validErr = parseChartBlock(
      JSON.stringify({
        title: "Bar ± SE",
        type: "bar",
        data: [
          { label: "A", value: 10, error: 1.5 },
          { label: "B", value: 12, error: 0 },
        ],
      }),
    );
    assert.equal(validErr.ok, true);

    const validCI = parseChartBlock(
      JSON.stringify({
        title: "Line 95% CI",
        type: "line",
        band: true,
        series: [
          {
            name: "Model",
            band: false,
            data: [
              { x: 1, y: 0.7, ciLow: 0.62, ciHigh: 0.78 },
              { x: 2, y: 0.85, ciLow: 0.8, ciHigh: 0.9 },
            ],
          },
        ],
      }),
    );
    assert.equal(validCI.ok, true);

    const validScatter = parseChartBlock(
      JSON.stringify({
        title: "Scatter CI",
        type: "scatter",
        series: [{ name: "S", data: [{ x: 1, y: 5, error: 0.8 }] }],
      }),
    );
    assert.equal(validScatter.ok, true);

    // Reject mixing error with ciLow/ciHigh
    assert.equal(
      parseChartBlock(
        JSON.stringify({
          title: "Mix",
          type: "bar",
          data: [{ label: "A", value: 10, error: 1, ciLow: 9, ciHigh: 11 }],
        }),
      ).ok,
      false,
    );
    // Reject unpaired ciLow / ciHigh
    assert.equal(
      parseChartBlock(
        JSON.stringify({ title: "Unpaired", type: "bar", data: [{ label: "A", value: 10, ciLow: 9 }] }),
      ).ok,
      false,
    );
    assert.equal(
      parseChartBlock(
        JSON.stringify({ title: "Unpaired", type: "bar", data: [{ label: "A", value: 10, ciHigh: 11 }] }),
      ).ok,
      false,
    );
    // Reject inverted bounds (ciLow > value or ciHigh < value)
    assert.equal(
      parseChartBlock(
        JSON.stringify({
          title: "Bad low",
          type: "bar",
          data: [{ label: "A", value: 10, ciLow: 11, ciHigh: 12 }],
        }),
      ).ok,
      false,
    );
    assert.equal(
      parseChartBlock(
        JSON.stringify({
          title: "Bad high",
          type: "bar",
          data: [{ label: "A", value: 10, ciLow: 8, ciHigh: 9 }],
        }),
      ).ok,
      false,
    );
    // Reject negative error and overflowing bounds
    assert.equal(
      parseChartBlock(
        JSON.stringify({ title: "Neg err", type: "bar", data: [{ label: "A", value: 10, error: -1 }] }),
      ).ok,
      false,
    );
    assert.equal(
      parseChartBlock('{"title":"Overflow","type":"bar","data":[{"label":"A","value":1e308,"error":1e308}]}').ok,
      false,
    );
    assert.equal(
      parseChartBlock('{"title":"Span overflow","type":"bar","data":[{"label":"A","value":0,"ciLow":-1e308,"ciHigh":1e308}]}').ok,
      false,
    );
    assert.equal(
      parseChartBlock('{"title":"Err span overflow","type":"bar","data":[{"label":"A","value":0,"error":1e308}]}').ok,
      false,
    );
    // Reject uncertainty on metric/histogram/heatmap and band flag on non-line charts
    assert.equal(
      parseChartBlock(
        JSON.stringify({ title: "Heatmap err", type: "heatmap", matrix: { rows: ["R"], cols: ["C"], values: [[1]] }, band: true }),
      ).ok,
      false,
    );
    assert.equal(
      parseChartBlock(
        JSON.stringify({ title: "Series band on scatter", type: "scatter", series: [{ name: "S", band: true, data: [{ x: 1, y: 2 }] }] }),
      ).ok,
      false,
    );
    assert.equal(
      parseChartBlock(
        JSON.stringify({ title: "Metric err", type: "metric", data: [{ label: "AUC", value: 0.9, error: 0.02 }] }),
      ).ok,
      false,
    );
    assert.equal(
      parseChartBlock(
        JSON.stringify({ title: "Hist err", type: "histogram", data: [{ label: "b1", value: 5, error: 1 }] }),
      ).ok,
      false,
    );
    assert.equal(
      parseChartBlock(
        JSON.stringify({ title: "Scatter band", type: "scatter", band: true, data: [{ label: "p", x: 1, value: 2 }] }),
      ).ok,
      false,
    );
    assert.equal(
      parseChartBlock(
        JSON.stringify({ title: "Bar band", type: "bar", band: false, data: [{ label: "p", value: 2 }] }),
      ).ok,
      false,
    );
  });

  it("scales bar layout across uncertainty extremes without altering legacy bars", () => {
    const legacy = parseChartBlock(
      JSON.stringify({
        title: "Legacy",
        type: "bar",
        data: [
          { label: "A", value: 5 },
          { label: "B", value: 10 },
        ],
      }),
    );
    assert.equal(legacy.ok, true);
    if (!legacy.ok) return;
    const legacyLayout = computeBarLayout(legacy.value);
    assert.equal(legacyLayout.hasUncertainty, false);
    assert.equal(legacyLayout.bars[0]?.ratio, 0.5);
    assert.equal(legacyLayout.bars[1]?.ratio, 1);

    const withErr = parseChartBlock(
      JSON.stringify({
        title: "With err",
        type: "bar",
        data: [
          { label: "Pos", value: 10, error: 10 },
          { label: "Neg", value: -10, ciLow: -15, ciHigh: -5 },
          { label: "ZeroErr", value: 4, error: 0 },
        ],
      }),
    );
    assert.equal(withErr.ok, true);
    if (!withErr.ok) return;
    const layout = computeBarLayout(withErr.value);
    assert.equal(layout.hasUncertainty, true);
    // scaleMax = max(|10|, |20|, |-15|, |-5|, |4|) = 20
    assert.equal(layout.bars[0]?.ratio, 0.5);
    assert.equal(layout.bars[0]?.lowRatio, 0);
    assert.equal(layout.bars[0]?.highRatio, 1);
    assert.equal(layout.bars[1]?.lowRatio, 5 / 20);
    assert.equal(layout.bars[1]?.highRatio, 15 / 20);
    assert.equal(layout.bars[2]?.lowRatio, 4 / 20);
    assert.equal(layout.bars[2]?.highRatio, 4 / 20);
    assert.equal(layout.bars[2]?.lowClipped, false);

    // Crossing-zero uncertainty sets lowClipped so BarView suppresses misleading 0% end cap
    const crossZero = parseChartBlock(
      JSON.stringify({
        title: "Cross zero",
        type: "bar",
        data: [
          { label: "PosCross", value: 10, ciLow: -5, ciHigh: 20 },
          { label: "ZeroVal", value: 0, error: 4 },
          { label: "NegCross", value: -10, ciLow: -20, ciHigh: 5 },
        ],
      }),
    );
    assert.equal(crossZero.ok, true);
    if (!crossZero.ok) return;
    const crossLayout = computeBarLayout(crossZero.value);
    assert.equal(crossLayout.bars[0]?.lowClipped, true);
    assert.equal(crossLayout.bars[1]?.lowClipped, true);
    assert.equal(crossLayout.bars[2]?.lowClipped, true);

    const sym = resolveUncertaintyBounds(10, 2);
    assert.ok(sym);
    assert.equal(formatUncertainty(sym, "ms"), "±2 ms");
    const asym = resolveUncertaintyBounds(0.8, undefined, 0.72, 0.89);
    assert.ok(asym);
    assert.equal(formatUncertainty(asym, "%"), "[0.72%, 0.89%]");
  });

  it("expands Y-domain for uncertainty, toggles band vs whiskers on line, and handles reversed X & gaps", () => {
    const baseSpec = {
      title: "CI test",
      type: "line" as const,
      series: [
        {
          name: "Curve",
          data: [
            { x: 1, y: 10, error: 5 },
            { x: 2, y: 12, error: 6 },
            { x: 3, y: 11 }, // gap breaks band
            { x: 4, y: 14, ciLow: 10, ciHigh: 22 }, // isolated point -> whisker
          ],
        },
      ],
    };

    const bandParsed = parseChartBlock(JSON.stringify(baseSpec));
    assert.equal(bandParsed.ok, true);
    if (!bandParsed.ok) return;
    const bandPlot = computeMultiSeriesPlot(bandParsed.value, 360, 200);
    assert.ok(bandPlot.yMin <= 5, `Expected yMin <= 5, got ${bandPlot.yMin}`);
    assert.ok(bandPlot.yMax >= 22, `Expected yMax >= 22, got ${bandPlot.yMax}`);
    assert.ok((bandPlot.series[0]?.bandSlices.length ?? 0) > 0, "Expected shaded band slices by default on line");
    assert.equal(bandPlot.series[0]?.points[0]?.showWhisker, false);
    assert.equal(bandPlot.series[0]?.points[1]?.showWhisker, false);
    assert.equal(bandPlot.series[0]?.points[2]?.showWhisker, undefined);
    assert.equal(bandPlot.series[0]?.points[3]?.showWhisker, true, "Isolated point after gap should show whisker");

    const whiskerParsed = parseChartBlock(JSON.stringify({ ...baseSpec, band: false }));
    assert.equal(whiskerParsed.ok, true);
    if (!whiskerParsed.ok) return;
    const whiskerPlot = computeMultiSeriesPlot(whiskerParsed.value, 360, 200);
    assert.equal(whiskerPlot.series[0]?.bandSlices.length, 0);
    assert.equal(whiskerPlot.series[0]?.points[0]?.showWhisker, true);
    assert.equal(whiskerPlot.series[0]?.points[1]?.showWhisker, true);
    assert.equal(whiskerPlot.series[0]?.points[3]?.showWhisker, true);

    // Reversed X ordering and slice cap
    const reversed = computeConfidenceBandSlices(
      [
        { index: 0, label: "b", xValue: 2, yValue: 10, px: 200, py: 50, lowPy: 70, highPy: 30 },
        { index: 1, label: "a", xValue: 1, yValue: 10, px: 50, py: 50, lowPy: 80, highPy: 20 },
      ],
      3,
      20,
    );
    assert.ok(reversed.slices.length > 0 && reversed.slices.length <= 20);
    for (const s of reversed.slices) {
      assert.ok(s.left >= 50 && s.left + s.width <= 200 + 1e-6);
      assert.ok(s.height >= 1 && Number.isFinite(s.top));
    }

    // Duplicate X (segWidth === 0) skipped cleanly and coveredIndices uses pt.index
    const dupX = computeConfidenceBandSlices([
      { index: 10, label: "a", xValue: 1, yValue: 5, px: 50, py: 50, lowPy: 60, highPy: 40 },
      { index: 11, label: "b", xValue: 1, yValue: 6, px: 50, py: 40, lowPy: 50, highPy: 30 },
      { index: 12, label: "c", xValue: 2, yValue: 7, px: 120, py: 30, lowPy: 40, highPy: 20 },
    ]);
    assert.ok(dupX.slices.length > 0);
    assert.equal(dupX.coveredIndices.has(10), false);
    assert.equal(dupX.coveredIndices.has(11), true);
    assert.equal(dupX.coveredIndices.has(12), true);

    // Single-series data mode on line respects band: false
    const singleLine = parseChartBlock(
      JSON.stringify({
        title: "Single line",
        type: "line",
        band: false,
        data: [
          { label: "t1", x: 1, value: 10, error: 2 },
          { label: "t2", x: 2, value: 14, error: 3 },
        ],
      }),
    );
    assert.equal(singleLine.ok, true);
    if (!singleLine.ok) return;
    const singlePlot = computeMultiSeriesPlot(singleLine.value, 320, 180);
    assert.equal(singlePlot.series[0]?.bandSlices.length, 0);
    assert.equal(singlePlot.series[0]?.points[0]?.showWhisker, true);

    // Extreme non-finite safety
    assert.deepEqual(computeConfidenceBandSlices([]), { slices: [], coveredIndices: new Set() });
    assert.deepEqual(
      computeConfidenceBandSlices(
        [
          { index: 0, label: "a", xValue: 0, yValue: 0, px: Number.NaN, py: 0, lowPy: 0, highPy: 10 },
          { index: 1, label: "b", xValue: 1, yValue: 0, px: 100, py: 0, lowPy: 0, highPy: 10 },
        ],
      ).slices,
      [],
    );
  });

  it("parses and lays out the canonical confidence-band-chart.json fixture cleanly", () => {
    const fixturePath = resolve(import.meta.dirname, "../fixtures/confidence-band-chart.json");
    const parsed = parseChartBlock(readFileSync(fixturePath, "utf8"));
    assert.equal(parsed.ok, true, parsed.ok ? undefined : parsed.error);
    if (!parsed.ok) return;

    const plot = computeMultiSeriesPlot(parsed.value, 480, 230);
    assert.equal(plot.series.length, 2);
    assert.ok((plot.series[0]?.bandSlices.length ?? 0) > 10);
    assert.ok((plot.series[1]?.bandSlices.length ?? 0) > 10);
    assert.equal(plot.referenceLines.length, 1);
    assert.ok(plot.yMin <= 0.61 && plot.yMax >= 0.94);
  });
});

describe("6-series categorical palette slot assignment", () => {
  it("assigns 6 distinct order-independent palette slots when series colors are omitted while preserving explicit colors and single-series accent", () => {
    const singleNamed = parseChartBlock(
      JSON.stringify({
        title: "Single named",
        type: "line",
        series: [{ name: "Latency", data: [{ x: 1, y: 10 }, { x: 2, y: 20 }] }],
      }),
    );
    assert.equal(singleNamed.ok, true);
    if (!singleNamed.ok) return;
    assert.equal(computeMultiSeriesPlot(singleNamed.value, 360, 200).series[0]?.explicitColor, "accent");

    const names = ["Model A", "Model B", "Model C", "Model D", "Model E", "Model F"];
    const make6 = (ordered: string[]) =>
      parseChartBlock(
        JSON.stringify({
          title: "6-series benchmark",
          type: "line",
          series: ordered.map((name, idx) => ({
            name,
            data: [
              { x: 1, y: idx + 1 },
              { x: 2, y: idx + 2 },
            ],
          })),
        }),
      );

    const p1 = make6(names);
    const p2 = make6([...names].reverse());
    assert.equal(p1.ok, true);
    assert.equal(p2.ok, true);
    if (!p1.ok || !p2.ok) return;

    const plot1 = computeMultiSeriesPlot(p1.value, 480, 230);
    const plot2 = computeMultiSeriesPlot(p2.value, 480, 230);
    assert.equal(new Set(plot1.series.map((s) => s.paletteSlot)).size, 6);
    assert.ok(plot1.series.every((s) => s.explicitColor === undefined));
    for (const s1 of plot1.series) {
      const s2 = plot2.series.find((s) => s.name === s1.name);
      assert.equal(s1.paletteSlot, s2?.paletteSlot, `Expected stable slot for "${s1.name}"`);
    }

    // Explicit series colors (e.g. volcano) stay preserved
    const volcano = parseChartBlock(
      readFileSync(resolve(import.meta.dirname, "../fixtures/volcano-chart.json"), "utf8"),
    );
    assert.equal(volcano.ok, true);
    if (!volcano.ok) return;
    const vPlot = computeMultiSeriesPlot(volcano.value, 480, 230);
    assert.equal(vPlot.series[0]?.explicitColor, "danger");
    assert.equal(vPlot.series[1]?.explicitColor, "accent");
    assert.equal(vPlot.series[2]?.explicitColor, "muted");
  });
});

describe("isCompositionalBarLayout and formatBarSelectionDetail", () => {
  it("suppresses share-of-total on Model AUC ± SE uncertainty bars and shows interval + ±error", () => {
    const parsed = parseChartBlock(
      JSON.stringify({
        title: "Model AUC ± SE",
        type: "bar",
        data: [
          { label: "XGBoost", value: 0.91, error: 0.02 },
          { label: "LightGBM", value: 0.9, error: 0.025 },
          { label: "Random Forest", value: 0.87, error: 0.04 },
          { label: "Logistic", value: 0.83, error: 0.03 },
        ],
      }),
    );
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    const layout = computeBarLayout(parsed.value);
    assert.equal(isCompositionalBarLayout(parsed.value, layout), false);

    const lightgbm = layout.bars[1];
    assert.ok(lightgbm);
    const detail = formatBarSelectionDetail(lightgbm, layout, parsed.value);
    assert.equal(/share/i.test(detail), false, `Expected no share wording, got: ${detail}`);
    assert.ok(detail.includes("0.875"), `Expected lower bound 0.875, got: ${detail}`);
    assert.ok(detail.includes("0.925"), `Expected upper bound 0.925, got: ${detail}`);
    assert.ok(detail.includes("±0.025"), `Expected ±0.025, got: ${detail}`);
  });

  it("handles crossing-zero uncertainty, asymmetric CI, and zero-error bars cleanly", () => {
    const crossing = parseChartBlock(
      JSON.stringify({
        title: "Effect ± SE",
        type: "bar",
        data: [
          { label: "Treatment", value: 0.2, error: 0.5 },
          { label: "Control", value: 0.5, error: 0 },
        ],
      }),
    );
    assert.equal(crossing.ok, true);
    if (!crossing.ok) return;
    const crossingLayout = computeBarLayout(crossing.value);
    assert.equal(crossingLayout.bars[0]?.lowClipped, true);
    const treatmentDetail = formatBarSelectionDetail(crossingLayout.bars[0]!, crossingLayout, crossing.value);
    assert.equal(/share/i.test(treatmentDetail), false);
    assert.ok(treatmentDetail.includes("-0.3"));
    assert.ok(treatmentDetail.includes("0.7"));
    assert.ok(treatmentDetail.includes("±0.5"));

    const zeroErrDetail = formatBarSelectionDetail(crossingLayout.bars[1]!, crossingLayout, crossing.value);
    assert.equal(/share/i.test(zeroErrDetail), false);
    assert.equal(zeroErrDetail, "Value: 0.5 (±0)");

    const asym = parseChartBlock(
      JSON.stringify({
        title: "Bootstrap CI",
        type: "bar",
        data: [
          { label: "A", value: 0.88, ciLow: 0.82, ciHigh: 0.93 },
          { label: "B", value: 0.79, ciLow: 0.72, ciHigh: 0.85 },
        ],
      }),
    );
    assert.equal(asym.ok, true);
    if (!asym.ok) return;
    const asymLayout = computeBarLayout(asym.value);
    const asymDetail = formatBarSelectionDetail(asymLayout.bars[0]!, asymLayout, asym.value);
    assert.equal(asymDetail, "Interval: 0.82 to 0.93");
    assert.equal(asymDetail.includes("±"), false);
  });

  it("treats unitless [0,1] scores summing > 1.05, intensive units, signed bars, single bars, and zero-total bars as non-compositional", () => {
    // Unitless AUC/F1 scores summing to 3.51 > 1.05
    const scores = parseChartBlock(
      JSON.stringify({
        title: "AUC Scores",
        type: "bar",
        data: [
          { label: "XGBoost", value: 0.91 },
          { label: "LightGBM", value: 0.9 },
          { label: "RF", value: 0.87 },
          { label: "LR", value: 0.83 },
        ],
      }),
    );
    assert.equal(scores.ok, true);
    if (!scores.ok) return;
    const scoresLayout = computeBarLayout(scores.value);
    assert.equal(isCompositionalBarLayout(scores.value, scoresLayout), false);
    assert.equal(
      formatBarSelectionDetail(scoresLayout.bars[1]!, scoresLayout, scores.value),
      "Value: 0.9 • Rank #2 of 4",
    );

    // Intensive / rate / score units (including compound slash units)
    for (const unit of ["ms", "pp", "%", "AUC", "°C", "r", "R²", "Hz", "nats", "dB", "km/h", "tokens/s"]) {
      const p = parseChartBlock(
        JSON.stringify({
          title: `Unit ${unit}`,
          type: "bar",
          unit,
          data: [
            { label: "A", value: 10 },
            { label: "B", value: 20 },
          ],
        }),
      );
      assert.equal(p.ok, true);
      if (!p.ok) return;
      const l = computeBarLayout(p.value);
      assert.equal(isCompositionalBarLayout(p.value, l), false, `Expected unit "${unit}" to be non-compositional`);
      const d = formatBarSelectionDetail(l.bars[0]!, l, p.value);
      assert.equal(/share/i.test(d), false, `Expected no share for unit "${unit}", got: ${d}`);
      assert.ok(d.includes("Rank #2 of 2"), `Expected rank for unit "${unit}", got: ${d}`);
    }

    // Signed negative bars
    const signed = parseChartBlock(
      JSON.stringify({
        title: "Residuals",
        type: "bar",
        data: [
          { label: "XGBoost", value: 0.021 },
          { label: "LightGBM", value: -0.014 },
          { label: "RF", value: 0.033 },
        ],
      }),
    );
    assert.equal(signed.ok, true);
    if (!signed.ok) return;
    assert.equal(isCompositionalBarLayout(signed.value, computeBarLayout(signed.value)), false);

    // Single bar chart (no Rank #1 of 1, no Share)
    const single = parseChartBlock(
      JSON.stringify({
        title: "Single",
        type: "bar",
        data: [{ label: "Only", value: 42 }],
      }),
    );
    assert.equal(single.ok, true);
    if (!single.ok) return;
    const singleLayout = computeBarLayout(single.value);
    assert.equal(isCompositionalBarLayout(single.value, singleLayout), false);
    assert.equal(formatBarSelectionDetail(singleLayout.bars[0]!, singleLayout, single.value), "Value: 42");

    // Zero-total bar chart
    const zeros = parseChartBlock(
      JSON.stringify({
        title: "Zeros",
        type: "bar",
        data: [
          { label: "A", value: 0 },
          { label: "B", value: 0 },
        ],
      }),
    );
    assert.equal(zeros.ok, true);
    if (!zeros.ok) return;
    assert.equal(isCompositionalBarLayout(zeros.value, computeBarLayout(zeros.value)), false);
  });

  it("keeps Share of total on compositional counts and proportions <= 1.05 and preserves bar.group", () => {
    const counts = parseChartBlock(
      JSON.stringify({
        title: "Traffic",
        type: "bar",
        unit: "requests",
        data: [
          { label: "Web", value: 45, group: "direct" },
          { label: "API", value: 30 },
          { label: "CLI", value: 25 },
        ],
      }),
    );
    assert.equal(counts.ok, true);
    if (!counts.ok) return;
    const countsLayout = computeBarLayout(counts.value);
    assert.equal(isCompositionalBarLayout(counts.value, countsLayout), true);
    assert.equal(
      formatBarSelectionDetail(countsLayout.bars[0]!, countsLayout, counts.value),
      "Share of total: 45% • Group: direct",
    );

    const props = parseChartBlock(
      JSON.stringify({
        title: "Mix",
        type: "bar",
        data: [
          { label: "Train", value: 0.4 },
          { label: "Val", value: 0.35 },
          { label: "Test", value: 0.25 },
        ],
      }),
    );
    assert.equal(props.ok, true);
    if (!props.ok) return;
    const propsLayout = computeBarLayout(props.value);
    assert.equal(isCompositionalBarLayout(props.value, propsLayout), true);
    assert.equal(
      formatBarSelectionDetail(propsLayout.bars[0]!, propsLayout, props.value),
      "Share of total: 40%",
    );

    // Group also preserved in non-compositional uncertainty output
    const groupedAuc = parseChartBlock(
      JSON.stringify({
        title: "Grouped AUC",
        type: "bar",
        data: [
          { label: "XGBoost", value: 0.91, error: 0.02, group: "gbdt" },
          { label: "LR", value: 0.83, error: 0.03, group: "linear" },
        ],
      }),
    );
    assert.equal(groupedAuc.ok, true);
    if (!groupedAuc.ok) return;
    const groupedLayout = computeBarLayout(groupedAuc.value);
    assert.equal(
      formatBarSelectionDetail(groupedLayout.bars[0]!, groupedLayout, groupedAuc.value),
      "Interval: 0.89 to 0.93 (±0.02) • Group: gbdt",
    );
  });

  it("handles mixed per-bar units, interval units, zero-width asymmetric CIs, empty unit override, percent alias, and non-finite inputs", () => {
    // Mixed per-bar units: neither compositional nor ranked
    const mixed = parseChartBlock(
      JSON.stringify({
        title: "Mixed",
        type: "bar",
        data: [
          { label: "Revenue", value: 500, unit: "USD" },
          { label: "Users", value: 200, unit: "users" },
        ],
      }),
    );
    assert.equal(mixed.ok, true);
    if (!mixed.ok) return;
    const mixedLayout = computeBarLayout(mixed.value);
    assert.equal(isCompositionalBarLayout(mixed.value, mixedLayout), false);
    assert.equal(formatBarSelectionDetail(mixedLayout.bars[0]!, mixedLayout, mixed.value), "Value: 500 USD");

    // Units shown on both interval bounds
    const pctErr = parseChartBlock(
      JSON.stringify({
        title: "Recall",
        type: "bar",
        unit: "%",
        data: [
          { label: "A", value: 90, error: 2 },
          { label: "B", value: 84, error: 3 },
        ],
      }),
    );
    assert.equal(pctErr.ok, true);
    if (!pctErr.ok) return;
    const pctLayout = computeBarLayout(pctErr.value);
    assert.equal(
      formatBarSelectionDetail(pctLayout.bars[0]!, pctLayout, pctErr.value),
      "Interval: 88% to 92% (±2%)",
    );

    // Zero-width asymmetric CI renders cleanly without bracketed duplicate
    const zeroAsym = parseChartBlock(
      JSON.stringify({
        title: "Tight CI",
        type: "bar",
        data: [{ label: "A", value: 0.5, ciLow: 0.5, ciHigh: 0.5 }],
      }),
    );
    assert.equal(zeroAsym.ok, true);
    if (!zeroAsym.ok) return;
    const zeroAsymLayout = computeBarLayout(zeroAsym.value);
    assert.equal(
      formatBarSelectionDetail(zeroAsymLayout.bars[0]!, zeroAsymLayout, zeroAsym.value),
      "Interval: 0.5 to 0.5",
    );

    // Empty-string bar.unit falls back to spec.unit
    const emptyUnit = parseChartBlock(
      JSON.stringify({
        title: "Latency",
        type: "bar",
        unit: "ms",
        data: [
          { label: "A", value: 12, unit: "" },
          { label: "B", value: 24 },
        ],
      }),
    );
    assert.equal(emptyUnit.ok, true);
    if (!emptyUnit.ok) return;
    const emptyUnitLayout = computeBarLayout(emptyUnit.value);
    assert.equal(
      formatBarSelectionDetail(emptyUnitLayout.bars[0]!, emptyUnitLayout, emptyUnit.value),
      "Value: 12 ms • Rank #2 of 2",
    );

    // "percent" unit alias is non-compositional
    const percentUnit = parseChartBlock(
      JSON.stringify({
        title: "Accuracy",
        type: "bar",
        unit: "percent",
        data: [
          { label: "A", value: 91 },
          { label: "B", value: 88 },
        ],
      }),
    );
    assert.equal(percentUnit.ok, true);
    if (!percentUnit.ok) return;
    assert.equal(isCompositionalBarLayout(percentUnit.value, computeBarLayout(percentUnit.value)), false);

    // Overflow total (Infinity) and direct NaN bypass never produce Share or #1 rank for NaN
    const overflow = parseChartBlock(
      JSON.stringify({
        title: "Overflow",
        type: "bar",
        data: [
          { label: "A", value: 1e308 },
          { label: "B", value: 1e308 },
        ],
      }),
    );
    assert.equal(overflow.ok, true);
    if (!overflow.ok) return;
    assert.equal(isCompositionalBarLayout(overflow.value, computeBarLayout(overflow.value)), false);

    const nanSpec = {
      title: "Direct NaN",
      type: "bar" as const,
      data: [
        { label: "Bad", value: Number.NaN },
        { label: "Best", value: 10 },
        { label: "Second", value: 5 },
      ],
    };
    const nanLayout = computeBarLayout(nanSpec);
    assert.equal(isCompositionalBarLayout(nanSpec, nanLayout), false);
    assert.equal(formatBarSelectionDetail(nanLayout.bars[0]!, nanLayout, nanSpec), "Value: NaN");
    assert.equal(
      formatBarSelectionDetail(nanLayout.bars[1]!, nanLayout, nanSpec),
      "Value: 10 • Rank #1 of 2",
    );
  });
});
