import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeBarLayout,
  computeHeatmapLayout,
  computeMultiSeriesPlot,
  computeNiceTicks,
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
