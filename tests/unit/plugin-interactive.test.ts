import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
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
