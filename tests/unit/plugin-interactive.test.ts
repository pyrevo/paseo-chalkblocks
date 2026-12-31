import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeInteractivePlot,
  computeInteractiveState,
  getDefaultParamValues,
  paramValueToRatio,
  parseInteractiveBlock,
  ratioToParamValue,
  resolveParamStep,
  snapParamValue,
} from "../../plugin/client/lib/interactive-engine.ts";

const DMR_SPEC = {
  title: "How the methylation ratio works",
  subtitle: "Adjust Treated methylation to see the ratio update live",
  params: [
    {
      name: "treated",
      label: "Adjusted methylation — Treated",
      min: 0,
      max: 100,
      default: 54,
      step: 1,
      unit: "%",
    },
  ],
  bars: [
    { label: "Healthy", value: 50, max: 100, unit: "%", color: "accent" as const },
    { label: "IMRD", value: 30, max: 100, unit: "%", color: "warning" as const },
    { label: "Treated", value: "treated", max: 100, unit: "%", color: "success" as const },
  ],
  outputs: [
    {
      label: "Ratio",
      expression: "(treated - 50) / (30 - 50)",
      formula: "r = ({{treated}} - 50) / (30 - 50)",
      precision: 2,
      color: "accent" as const,
    },
  ],
  presets: [
    { label: "Baseline (54%)", values: { treated: 54 } },
    { label: "Matches IMRD (30%)", values: { treated: 30 } },
    { label: "Matches Healthy (50%)", values: { treated: 50 } },
  ],
  caption: "Hypothetical single-region example.",
};

describe("parseInteractiveBlock and computeInteractiveState", () => {
  it("parses a full DMR methylation ratio spec and computes live state updates", () => {
    const parsed = parseInteractiveBlock(JSON.stringify(DMR_SPEC));
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    const defaults = getDefaultParamValues(parsed.value);
    assert.deepEqual(defaults, { treated: 54 });

    const initial = computeInteractiveState(parsed.value, defaults);
    assert.equal(initial.bars.length, 3);
    assert.equal(initial.bars[0]?.formattedValue, "50%");
    assert.equal(initial.bars[0]?.ratio, 0.5);
    assert.equal(initial.bars[1]?.formattedValue, "30%");
    assert.equal(initial.bars[1]?.ratio, 0.3);
    assert.equal(initial.bars[2]?.formattedValue, "54%");
    assert.equal(initial.bars[2]?.ratio, 0.54);
    assert.equal(initial.outputs[0]?.value, -0.2);
    assert.equal(initial.outputs[0]?.formattedValue, "-0.20");
    assert.equal(initial.outputs[0]?.formattedFormula, "r = (54 - 50) / (30 - 50)");

    const updated = computeInteractiveState(parsed.value, { treated: 30 });
    assert.equal(updated.bars[2]?.formattedValue, "30%");
    assert.equal(updated.outputs[0]?.value, 1);
    assert.equal(updated.outputs[0]?.formattedValue, "1.00");
    assert.equal(updated.outputs[0]?.formattedFormula, "r = (30 - 50) / (30 - 50)");
  });

  it("handles division by zero singularities safely in computed outputs", () => {
    const divZeroParsed = parseInteractiveBlock(
      JSON.stringify({
        title: "Division guard",
        params: [{ name: "denom", label: "Denominator", min: -5, max: 5, default: 0, step: 1 }],
        outputs: [{ label: "Reciprocal", expression: "1 / denom", precision: 2 }],
      }),
    );
    assert.equal(divZeroParsed.ok, true);
    if (!divZeroParsed.ok) return;

    const state = computeInteractiveState(divZeroParsed.value, { denom: 0 });
    assert.equal(state.outputs[0]?.value, null);
    assert.equal(state.outputs[0]?.formattedValue, "undefined");
  });

  it("snaps parameter values without floating-point drift and round-trips track ratios", () => {
    const param = { name: "lr", label: "Learning rate", min: 0, max: 1, default: 0.3, step: 0.1 };
    assert.equal(resolveParamStep(param), 0.1);
    assert.equal(snapParamValue(0.30000000000000004, param), 0.3);
    assert.equal(snapParamValue(-5, param), 0);
    assert.equal(snapParamValue(5, param), 1);

    const ratio = paramValueToRatio(0.3, param);
    assert.ok(Math.abs(ratio - 0.3) < 1e-12);
    assert.equal(ratioToParamValue(ratio, param), 0.3);
    assert.equal(ratioToParamValue(Number.NaN, param), 0.3);
    assert.equal(ratioToParamValue(-1, param), 0);
    assert.equal(ratioToParamValue(2, param), 1);

    // Uneven step preserves exact max endpoint
    const uneven = { name: "u", label: "U", min: 0, max: 1, default: 0, step: 0.3 };
    assert.equal(snapParamValue(1, uneven), 1);
    assert.equal(snapParamValue(0, uneven), 0);

    // Tiny step avoids toFixed(12) collapse to 0
    const tiny = { name: "t", label: "T", min: 0, max: 1e-13, default: 0, step: 1e-15 };
    assert.equal(snapParamValue(5e-14, tiny), 5e-14);
  });

  it("rejects invalid parameter bounds, reserved/prototype names, unknown vars, bad presets, and non-finite values", () => {
    const badBounds = parseInteractiveBlock(
      JSON.stringify({
        title: "Bad",
        params: [{ name: "x", label: "X", min: 10, max: 10, default: 10 }],
        outputs: [{ label: "Y", expression: "x" }],
      }),
    );
    assert.equal(badBounds.ok, false);

    const defaultOutOfRange = parseInteractiveBlock(
      JSON.stringify({
        title: "Bad",
        params: [{ name: "x", label: "X", min: 0, max: 10, default: 20 }],
        outputs: [{ label: "Y", expression: "x" }],
      }),
    );
    assert.equal(defaultOutOfRange.ok, false);

    const duplicateParams = parseInteractiveBlock(
      JSON.stringify({
        title: "Bad",
        params: [
          { name: "x", label: "X1", min: 0, max: 10, default: 1 },
          { name: "x", label: "X2", min: 0, max: 10, default: 2 },
        ],
        outputs: [{ label: "Y", expression: "x" }],
      }),
    );
    assert.equal(duplicateParams.ok, false);

    for (const badName of ["pi", "e", "sin", "max", "__proto__", "constructor"]) {
      const res = parseInteractiveBlock(
        JSON.stringify({
          title: "Bad name",
          params: [{ name: badName, label: "Bad", min: 0, max: 10, default: 1 }],
          outputs: [{ label: "Y", expression: "1" }],
        }),
      );
      assert.equal(res.ok, false, `Expected param name "${badName}" to be rejected`);
    }

    const unknownOutputVar = parseInteractiveBlock(
      JSON.stringify({
        title: "Bad output var",
        params: [{ name: "x", label: "X", min: 0, max: 10, default: 1 }],
        outputs: [{ label: "Y", expression: "z + 1" }],
      }),
    );
    assert.equal(unknownOutputVar.ok, false);

    const unknownBarVar = parseInteractiveBlock(
      JSON.stringify({
        title: "Bad bar var",
        params: [{ name: "x", label: "X", min: 0, max: 10, default: 1 }],
        bars: [{ label: "B", value: "missing" }],
        outputs: [{ label: "Y", expression: "x" }],
      }),
    );
    assert.equal(unknownBarVar.ok, false);

    const badSyntax = parseInteractiveBlock(
      JSON.stringify({
        title: "Bad syntax",
        params: [{ name: "x", label: "X", min: 0, max: 10, default: 1 }],
        outputs: [{ label: "Y", expression: "x +" }],
      }),
    );
    assert.equal(badSyntax.ok, false);

    const unknownPresetParam = parseInteractiveBlock(
      JSON.stringify({
        title: "Bad preset",
        params: [{ name: "x", label: "X", min: 0, max: 10, default: 1 }],
        outputs: [{ label: "Y", expression: "x" }],
        presets: [{ label: "P", values: { other: 2 } }],
      }),
    );
    assert.equal(unknownPresetParam.ok, false);

    const outOfRangePreset = parseInteractiveBlock(
      JSON.stringify({
        title: "Bad preset range",
        params: [{ name: "x", label: "X", min: 0, max: 10, default: 1 }],
        outputs: [{ label: "Y", expression: "x" }],
        presets: [{ label: "P", values: { x: 99 } }],
      }),
    );
    assert.equal(outOfRangePreset.ok, false);

    const nonFinite = parseInteractiveBlock(
      '{"title":"Inf","params":[{"name":"x","label":"X","min":0,"max":1e309,"default":1}],"outputs":[{"label":"Y","expression":"x"}]}',
    );
    assert.equal(nonFinite.ok, false);

    // Prototype keys inside presets[].values must be rejected before Zod strips them
    for (const protoKey of ["__proto__", "constructor", "prototype"]) {
      const res = parseInteractiveBlock(
        `{"title":"Proto","params":[{"name":"x","label":"X","min":0,"max":10,"default":1}],"outputs":[{"label":"Y","expression":"x"}],"presets":[{"label":"P","values":{"${protoKey}":1}}]}`,
      );
      assert.equal(res.ok, false, `Expected preset key "${protoKey}" to be rejected`);
    }

    const emptyPreset = parseInteractiveBlock(
      JSON.stringify({
        title: "Empty preset",
        params: [{ name: "x", label: "X", min: 0, max: 10, default: 1 }],
        outputs: [{ label: "Y", expression: "x" }],
        presets: [{ label: "Empty", values: {} }],
      }),
    );
    assert.equal(emptyPreset.ok, false);
  });
});

describe("output thresholds", () => {
  it("resolves first-match-wins threshold badges with open-ended and inclusive bounds", () => {
    const parsed = parseInteractiveBlock(
      JSON.stringify({
        title: "Shrinkage verdict",
        params: [{ name: "lam", label: "λ", min: 0, max: 5, default: 0, step: 0.5 }],
        outputs: [
          {
            label: "Shrinkage factor",
            expression: "1 / (1 + lam)",
            precision: 2,
            thresholds: [
              { min: 0.75, label: "Light shrinkage", tone: "warning" },
              { min: 0.35, max: 0.75, label: "Balanced", tone: "success" },
              { max: 0.35, label: "Heavy shrinkage", tone: "danger" },
            ],
          },
        ],
      }),
    );
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    // 1 / 1 = 1.00 >= 0.75 -> Light
    assert.deepEqual(computeInteractiveState(parsed.value, { lam: 0 }).outputs[0]?.threshold, {
      label: "Light shrinkage",
      tone: "warning",
    });
    // Boundary 1 / (1 + 1/3) = 0.75 matches first rule (>= 0.75)
    assert.deepEqual(computeInteractiveState(parsed.value, { lam: 1 / 3 }).outputs[0]?.threshold, {
      label: "Light shrinkage",
      tone: "warning",
    });
    // 1 / (1 + 1) = 0.50 -> Balanced
    assert.deepEqual(computeInteractiveState(parsed.value, { lam: 1 }).outputs[0]?.threshold, {
      label: "Balanced",
      tone: "success",
    });
    // 1 / (1 + 4) = 0.20 <= 0.35 -> Heavy
    assert.deepEqual(computeInteractiveState(parsed.value, { lam: 4 }).outputs[0]?.threshold, {
      label: "Heavy shrinkage",
      tone: "danger",
    });
  });

  it("omits threshold badge when output is null and rejects invalid threshold definitions", () => {
    const divZero = parseInteractiveBlock(
      JSON.stringify({
        title: "Guard",
        params: [{ name: "d", label: "d", min: -2, max: 2, default: 0 }],
        outputs: [
          {
            label: "Inv",
            expression: "1 / d",
            thresholds: [{ min: 0, label: "Positive", tone: "success" }],
          },
        ],
      }),
    );
    assert.equal(divZero.ok, true);
    if (!divZero.ok) return;
    assert.equal(computeInteractiveState(divZero.value, { d: 0 }).outputs[0]?.threshold, undefined);

    const emptyBound = parseInteractiveBlock(
      JSON.stringify({
        title: "Bad",
        params: [{ name: "x", label: "X", min: 0, max: 1, default: 0.5 }],
        outputs: [
          {
            label: "Y",
            expression: "x",
            thresholds: [{ label: "No bounds", tone: "neutral" }],
          },
        ],
      }),
    );
    assert.equal(emptyBound.ok, false);

    const inverted = parseInteractiveBlock(
      JSON.stringify({
        title: "Bad",
        params: [{ name: "x", label: "X", min: 0, max: 1, default: 0.5 }],
        outputs: [
          {
            label: "Y",
            expression: "x",
            thresholds: [{ min: 0.8, max: 0.2, label: "Inverted", tone: "danger" }],
          },
        ],
      }),
    );
    assert.equal(inverted.ok, false);
  });
});

describe("live parametric curves (plot)", () => {
  it("parses sigmoid multi-curve spec and updates plot curves and markerX dynamically", () => {
    const parsed = parseInteractiveBlock(
      JSON.stringify({
        title: "Logistic Sigmoid",
        params: [
          { name: "k", label: "Steepness (k)", min: 0.5, max: 5, default: 1, step: 0.5 },
          { name: "x0", label: "Midpoint (x0)", min: -4, max: 4, default: 0, step: 0.5 },
        ],
        plot: {
          xVar: "x",
          xMin: -5,
          xMax: 5,
          steps: 20,
          xLabel: "z",
          yLabel: "σ(z)",
          yMin: 0,
          yMax: 1,
          markerX: "x0",
          curves: [
            { name: "Sigmoid", expression: "1 / (1 + exp(-k * (x - x0)))", color: "accent" },
            { name: "Baseline", expression: "0.5", color: "muted" },
          ],
        },
        outputs: [{ label: "At midpoint", expression: "1 / (1 + exp(-k * (x0 - x0)))", precision: 2 }],
      }),
    );
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    const plotA = computeInteractivePlot(parsed.value, { k: 1, x0: 0 }, 420, 200);
    assert.equal(plotA.hasFinitePoints, true);
    assert.equal(plotA.curves.length, 2);
    assert.equal(plotA.curves[0]?.samples[0]?.x, -5);
    assert.equal(plotA.curves[0]?.samples[plotA.curves[0].samples.length - 1]?.x, 5);
    assert.equal(plotA.curves[0]?.segments.length, 20);
    assert.ok(plotA.marker);
    assert.equal(plotA.marker?.x, 0);
    assert.equal(plotA.marker?.points.length, 2);
    assert.equal(plotA.marker?.points[0]?.yValue, 0.5);

    const plotB = computeInteractivePlot(parsed.value, { k: 4, x0: 2 }, 420, 200);
    assert.equal(plotB.marker?.x, 2);
    const valAtX1A = plotA.curves[0]?.samples.find((p) => p.x === 1)?.y ?? null;
    const valAtX1B = plotB.curves[0]?.samples.find((p) => p.x === 1)?.y ?? null;
    assert.ok(valAtX1A !== null && valAtX1B !== null && valAtX1A > valAtX1B);

    // Out-of-range marker is omitted cleanly
    const parsedOutMarker = parseInteractiveBlock(
      JSON.stringify({
        title: "Out marker",
        params: [{ name: "m", label: "m", min: -10, max: 10, default: 9 }],
        plot: {
          xMin: 0,
          xMax: 4,
          markerX: "m",
          curves: [{ name: "Linear", expression: "x" }],
        },
        outputs: [{ label: "M", expression: "m" }],
      }),
    );
    assert.equal(parsedOutMarker.ok, true);
    if (!parsedOutMarker.ok) return;
    assert.equal(computeInteractivePlot(parsedOutMarker.value, { m: 9 }, 400, 180).marker, null);
  });

  it("breaks segments at singularities and clips segments strictly to explicit [yMin, yMax]", () => {
    const parsed = parseInteractiveBlock(
      JSON.stringify({
        title: "Reciprocal",
        params: [{ name: "a", label: "Scale", min: 1, max: 2, default: 1 }],
        plot: {
          xMin: -2,
          xMax: 2,
          steps: 4, // hits x = -2, -1, 0 (null!), 1, 2
          yMin: -1.5,
          yMax: 1.5,
          curves: [{ name: "a/x", expression: "a / x" }],
        },
        outputs: [{ label: "a", expression: "a" }],
      }),
    );
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    const layout = computeInteractivePlot(parsed.value, { a: 1 }, 400, 200);
    const curve = layout.curves[0];
    assert.ok(curve);
    assert.equal(curve.samples[2]?.y, null);
    // Only segments [-2 -> -1] and [1 -> 2] remain; neither crosses x = 0
    assert.equal(curve.segments.length, 2);

    // Clipping test: y = x on [-10, 10] with yMin=-2, yMax=2 -> endpoints stay inside plot box
    const clipParsed = parseInteractiveBlock(
      JSON.stringify({
        title: "Clipped line",
        params: [{ name: "s", label: "Slope", min: 1, max: 2, default: 1 }],
        plot: {
          xMin: -10,
          xMax: 10,
          steps: 4,
          yMin: -2,
          yMax: 2,
          curves: [{ name: "sx", expression: "s * x" }],
        },
        outputs: [{ label: "s", expression: "s" }],
      }),
    );
    assert.equal(clipParsed.ok, true);
    if (!clipParsed.ok) return;

    const clipLayout = computeInteractivePlot(clipParsed.value, { s: 1 }, 400, 200);
    const topBound = clipLayout.padding.top - 1e-6;
    const bottomBound = 200 - clipLayout.padding.bottom + 1e-6;
    const segs = clipLayout.curves[0]?.segments ?? [];
    assert.ok(segs.length >= 1);
    for (const seg of segs) {
      assert.ok(seg.y1 >= topBound && seg.y1 <= bottomBound, `y1 out of bounds: ${seg.y1}`);
      assert.ok(seg.y2 >= topBound && seg.y2 <= bottomBound, `y2 out of bounds: ${seg.y2}`);
    }

    // All-null curve reports hasFinitePoints: false
    const allNullParsed = parseInteractiveBlock(
      JSON.stringify({
        title: "All null",
        params: [{ name: "p", label: "p", min: 1, max: 2, default: 1 }],
        plot: {
          xMin: 1,
          xMax: 5,
          steps: 4,
          curves: [{ name: "sqrt_neg", expression: "sqrt(-x)" }],
        },
        outputs: [{ label: "p", expression: "p" }],
      }),
    );
    assert.equal(allNullParsed.ok, true);
    if (!allNullParsed.ok) return;
    assert.equal(
      computeInteractivePlot(allNullParsed.value, { p: 1 }, 400, 200).hasFinitePoints,
      false,
    );
  });

  it("rejects invalid plot bounds, reserved/colliding xVar, bad steps, dup curves, and xVar in markerX", () => {
    const cases: Array<[string, Record<string, unknown>]> = [
      [
        "xMax <= xMin",
        {
          title: "Bad X",
          params: [{ name: "a", label: "a", min: 0, max: 1, default: 0.5 }],
          plot: { xMin: 5, xMax: 5, curves: [{ name: "c", expression: "x" }] },
          outputs: [{ label: "a", expression: "a" }],
        },
      ],
      [
        "yMax <= yMin",
        {
          title: "Bad Y",
          params: [{ name: "a", label: "a", min: 0, max: 1, default: 0.5 }],
          plot: { xMin: 0, xMax: 1, yMin: 2, yMax: 1, curves: [{ name: "c", expression: "x" }] },
          outputs: [{ label: "a", expression: "a" }],
        },
      ],
      [
        "reserved xVar",
        {
          title: "Bad xVar",
          params: [{ name: "a", label: "a", min: 0, max: 1, default: 0.5 }],
          plot: { xVar: "pi", xMin: 0, xMax: 1, curves: [{ name: "c", expression: "a" }] },
          outputs: [{ label: "a", expression: "a" }],
        },
      ],
      [
        "xVar collides with param",
        {
          title: "Collision",
          params: [{ name: "x", label: "x", min: 0, max: 1, default: 0.5 }],
          plot: { xVar: "x", xMin: 0, xMax: 1, curves: [{ name: "c", expression: "x" }] },
          outputs: [{ label: "x", expression: "x" }],
        },
      ],
      [
        "duplicate curve names",
        {
          title: "Dup curves",
          params: [{ name: "a", label: "a", min: 0, max: 1, default: 0.5 }],
          plot: {
            xMin: 0,
            xMax: 1,
            curves: [
              { name: "C", expression: "x" },
              { name: "C", expression: "x * 2" },
            ],
          },
          outputs: [{ label: "a", expression: "a" }],
        },
      ],
      [
        "steps > 60",
        {
          title: "Too many steps",
          params: [{ name: "a", label: "a", min: 0, max: 1, default: 0.5 }],
          plot: { xMin: 0, xMax: 1, steps: 61, curves: [{ name: "c", expression: "x" }] },
          outputs: [{ label: "a", expression: "a" }],
        },
      ],
      [
        "steps < 4",
        {
          title: "Too few steps",
          params: [{ name: "a", label: "a", min: 0, max: 1, default: 0.5 }],
          plot: { xMin: 0, xMax: 1, steps: 3, curves: [{ name: "c", expression: "x" }] },
          outputs: [{ label: "a", expression: "a" }],
        },
      ],
      [
        "unknown var in curve",
        {
          title: "Unknown curve var",
          params: [{ name: "a", label: "a", min: 0, max: 1, default: 0.5 }],
          plot: { xMin: 0, xMax: 1, curves: [{ name: "c", expression: "x + nope" }] },
          outputs: [{ label: "a", expression: "a" }],
        },
      ],
      [
        "xVar used in markerX",
        {
          title: "Bad markerX",
          params: [{ name: "a", label: "a", min: 0, max: 1, default: 0.5 }],
          plot: { xMin: 0, xMax: 1, markerX: "x", curves: [{ name: "c", expression: "x" }] },
          outputs: [{ label: "a", expression: "a" }],
        },
      ],
    ];

    for (const [label, payload] of cases) {
      assert.equal(parseInteractiveBlock(JSON.stringify(payload)).ok, false, `Expected rejection for: ${label}`);
    }
  });

  it("handles single-sided y bounds, overflowing dy clipping, huge constants, odd-step poles, and tiny domains", () => {
    // 1. Single-sided yMin with normal curve keeps ticks strictly inside [yMin, yMax]
    const yMinOnly = parseInteractiveBlock(
      JSON.stringify({
        title: "yMin only",
        params: [{ name: "a", label: "a", min: 0, max: 1, default: 0.2 }],
        plot: { xMin: 0, xMax: 1.6, steps: 4, yMin: 0.2, curves: [{ name: "c", expression: "a + x" }] },
        outputs: [{ label: "a", expression: "a" }],
      }),
    );
    assert.equal(yMinOnly.ok, true);
    if (!yMinOnly.ok) return;
    const yMinLayout = computeInteractivePlot(yMinOnly.value, { a: 0.2 }, 400, 200);
    assert.ok(yMinLayout.yMax > yMinLayout.yMin);
    for (const t of yMinLayout.yTicks) {
      assert.ok(t >= yMinLayout.yMin - 1e-9 && t <= yMinLayout.yMax + 1e-9, `yTick out of range: ${t}`);
    }

    // 2. Single-sided yMax below all curve values never swaps/overrides explicit yMax
    const yMaxBelow = parseInteractiveBlock(
      JSON.stringify({
        title: "yMax below",
        params: [{ name: "a", label: "a", min: 0, max: 1, default: 1 }],
        plot: { xMin: 0, xMax: 1, steps: 4, yMax: 5, curves: [{ name: "c", expression: "10" }] },
        outputs: [{ label: "a", expression: "a" }],
      }),
    );
    assert.equal(yMaxBelow.ok, true);
    if (!yMaxBelow.ok) return;
    const yMaxBelowLayout = computeInteractivePlot(yMaxBelow.value, { a: 1 }, 400, 200);
    assert.equal(yMaxBelowLayout.yMax, 5);
    assert.ok(yMaxBelowLayout.yMin < yMaxBelowLayout.yMax);

    // 3. All-null curve with single-sided yMin never inverts axis
    const nullYMin = parseInteractiveBlock(
      JSON.stringify({
        title: "Null yMin",
        params: [{ name: "a", label: "a", min: 0, max: 1, default: 1 }],
        plot: { xMin: 1, xMax: 4, steps: 4, yMin: 5, curves: [{ name: "c", expression: "sqrt(-x)" }] },
        outputs: [{ label: "a", expression: "a" }],
      }),
    );
    assert.equal(nullYMin.ok, true);
    if (!nullYMin.ok) return;
    const nullYMinLayout = computeInteractivePlot(nullYMin.value, { a: 1 }, 400, 200);
    assert.ok(nullYMinLayout.yMax > nullYMinLayout.yMin);

    // 4. Overflowing dy clipping produces finite segments inside bounds (never NaN)
    const hugeJump = parseInteractiveBlock(
      JSON.stringify({
        title: "Huge jump",
        params: [{ name: "a", label: "a", min: 1, max: 2, default: 1 }],
        plot: {
          xMin: -1,
          xMax: 1,
          steps: 5,
          yMin: -10,
          yMax: 10,
          curves: [{ name: "sgn", expression: "sign(x) * 1e308" }],
        },
        outputs: [{ label: "a", expression: "a" }],
      }),
    );
    assert.equal(hugeJump.ok, true);
    if (!hugeJump.ok) return;
    const hugeJumpLayout = computeInteractivePlot(hugeJump.value, { a: 1 }, 400, 200);
    for (const seg of hugeJumpLayout.curves[0]?.segments ?? []) {
      assert.ok(Number.isFinite(seg.y1) && Number.isFinite(seg.y2) && Number.isFinite(seg.length));
    }

    // 5. Constant huge curve does not collapse to [0, 1] or emit NaN segments
    const hugeConst = parseInteractiveBlock(
      JSON.stringify({
        title: "Huge const",
        params: [{ name: "a", label: "a", min: 1, max: 2, default: 1 }],
        plot: { xMin: 0, xMax: 1, steps: 4, curves: [{ name: "c", expression: "1.6e308" }] },
        outputs: [{ label: "a", expression: "a" }],
      }),
    );
    assert.equal(hugeConst.ok, true);
    if (!hugeConst.ok) return;
    const hugeConstLayout = computeInteractivePlot(hugeConst.value, { a: 1 }, 400, 200);
    assert.ok(hugeConstLayout.yMin > 1e307);
    for (const seg of hugeConstLayout.curves[0]?.segments ?? []) {
      assert.ok(Number.isFinite(seg.y1) && Number.isFinite(seg.y2) && Number.isFinite(seg.length));
    }

    // 6. Odd-step pole straddling opposite bounds skips spurious cross-asymptote segment
    const oddPole = parseInteractiveBlock(
      JSON.stringify({
        title: "Odd pole",
        params: [{ name: "a", label: "a", min: 1, max: 2, default: 1 }],
        plot: {
          xMin: -2,
          xMax: 2,
          steps: 41,
          yMin: -5,
          yMax: 5,
          curves: [{ name: "inv", expression: "a / x" }],
        },
        outputs: [{ label: "a", expression: "a" }],
      }),
    );
    assert.equal(oddPole.ok, true);
    if (!oddPole.ok) return;
    const oddPoleLayout = computeInteractivePlot(oddPole.value, { a: 1 }, 400, 200);
    assert.equal(
      oddPoleLayout.curves[0]?.segments.some((seg) => seg.x1 < 215 && seg.x2 > 215 && Math.abs(seg.angleDeg) > 80),
      false,
      "Expected no vertical cross-asymptote segment connecting -y to +y across x = 0",
    );

    // 7. Tiny domain keeps ticks inside [xMin, xMax] and [yMin, yMax]
    const tinyDomain = parseInteractiveBlock(
      JSON.stringify({
        title: "Tiny domain",
        params: [{ name: "a", label: "a", min: 0, max: 1, default: 1 }],
        plot: {
          xMin: 0,
          xMax: 1.1e-13,
          steps: 4,
          yMin: 0,
          yMax: 1.1e-13,
          curves: [{ name: "id", expression: "x" }],
        },
        outputs: [{ label: "a", expression: "a" }],
      }),
    );
    assert.equal(tinyDomain.ok, true);
    if (!tinyDomain.ok) return;
    const tinyLayout = computeInteractivePlot(tinyDomain.value, { a: 1 }, 400, 200);
    for (const t of tinyLayout.xTicks) {
      assert.ok(t >= 0 && t <= 1.1e-13 + 1e-20, `xTick outside tiny domain: ${t}`);
    }
    for (const t of tinyLayout.yTicks) {
      assert.ok(t >= 0 && t <= 1.1e-13 + 1e-20, `yTick outside tiny domain: ${t}`);
    }
  });
});
