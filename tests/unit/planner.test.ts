import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildInstallPlan } from "../../src/planner.ts";
import type { PluginCatalog } from "../../src/types.ts";

function createPlannerCatalog(): PluginCatalog {
  return {
    schemaVersion: 1,
    targetPaseoVersion: ">=0.23.2",
    capabilities: [
      {
        id: "latex-math",
        label: "LaTeX math",
        priority: "high",
        description: "Math equations rendered inline.",
      },
      {
        id: "clean-chat-typography",
        label: "Clean chat typography",
        priority: "high",
        description: "Cleaner chat layout.",
      },
    ],
    plugins: [
      {
        id: "advanced-markdown",
        name: "Advanced Markdown",
        slug: "custyhs/advanced-markdown",
        registryUrl: "https://paseo.sh/plugins/custyhs/advanced-markdown",
        category: "math-markdown",
        summary: "LaTeX and Mermaid rendering.",
        paseoApis: ["addTimelineTransformer"],
        modifiesPaseoChrome: false,
        platforms: { desktop: "full", web: "full", mobile: "fallback" },
        capabilities: { "latex-math": "full" },
      },
      {
        id: "refined-chat",
        name: "Refined Chat",
        slug: "genodevelop/refined-chat",
        registryUrl: "https://paseo.sh/plugins/genodevelop/refined-chat",
        category: "chat-ui",
        summary: "Readable chat UI.",
        paseoApis: ["addTimelineTransformer"],
        modifiesPaseoChrome: false,
        platforms: { desktop: "full", web: "full", mobile: "fallback" },
        capabilities: { "clean-chat-typography": "full" },
      },
      {
        id: "chat-polish",
        name: "Chat Polish",
        slug: "lthieu96/chat-polish",
        registryUrl: "https://paseo.sh/plugins/lthieu96/chat-polish",
        category: "chat-ui",
        summary: "Alternative chat polish.",
        paseoApis: ["addTimelineTransformer"],
        modifiesPaseoChrome: false,
        platforms: { desktop: "full", web: "full", mobile: "fallback" },
        capabilities: { "clean-chat-typography": "full" },
      },
      {
        id: "markdown-styler",
        name: "Markdown Styler",
        slug: "Moyf/paseo-markdown-styler",
        registryUrl: "https://paseo.sh/plugins/Moyf/paseo-markdown-styler",
        category: "chat-ui",
        summary: "CSS styling.",
        paseoApis: ["client/web"],
        modifiesPaseoChrome: false,
        platforms: { desktop: "full", web: "full", mobile: "unsupported" },
        capabilities: { "clean-chat-typography": "partial" },
      },
      {
        id: "paseo-refined",
        name: "Paseo Refined",
        slug: "moxonbox/paseo-refined",
        registryUrl: "https://paseo.sh/plugins/moxonbox/paseo-refined",
        category: "layout",
        summary: "Alters Paseo layout chrome.",
        paseoApis: ["addWorkspacePanel"],
        modifiesPaseoChrome: true,
        platforms: { desktop: "full", web: "full", mobile: "fallback" },
        capabilities: {},
      },
    ],
    conflictRules: [
      {
        id: "chat-timeline-renderer",
        severity: "error",
        pluginIds: ["refined-chat", "chat-polish"],
        reason: "Competing timeline transformers.",
      },
      {
        id: "style-overlap",
        severity: "warning",
        pluginIds: ["refined-chat", "markdown-styler"],
        reason: "Overlapping typography rules.",
      },
    ],
    profiles: [
      {
        id: "clean",
        name: "Clean Stack",
        description: "Safe profile.",
        recommended: true,
        pluginIds: ["advanced-markdown", "refined-chat"],
      },
      {
        id: "warning-only",
        name: "Warning Stack",
        description: "Overlap warning profile.",
        recommended: false,
        pluginIds: ["advanced-markdown", "refined-chat", "markdown-styler"],
      },
      {
        id: "blocked",
        name: "Blocked Stack",
        description: "Mutually exclusive profile.",
        recommended: false,
        pluginIds: ["refined-chat", "chat-polish"],
      },
    ],
  };
}

describe("buildInstallPlan", () => {
  it("builds deterministic dry-run install, verify, uninstall commands, and prerequisites for a clean profile", () => {
    const plan = buildInstallPlan(createPlannerCatalog(), "clean");

    assert.equal(plan.profileId, "clean");
    assert.equal(plan.profileName, "Clean Stack");
    assert.deepEqual(plan.warnings, []);
    assert.deepEqual(plan.overriddenConflicts, []);
    assert.deepEqual(plan.installCommands, [
      "paseo plugin add custyhs/advanced-markdown",
      "paseo plugin add genodevelop/refined-chat",
    ]);
    assert.equal(plan.verifyCommand, "paseo plugin ls");
    assert.deepEqual(plan.uninstallCommands, [
      "paseo plugin remove advanced-markdown",
      "paseo plugin remove refined-chat",
    ]);
    assert.ok(
      plan.prerequisites.some((line) => line.includes("pluginsEnabled")),
      "Expected prerequisites to mention pluginsEnabled",
    );
  });

  it("refuses to build a plan when blocking error conflicts exist unless allowConflicts is true", () => {
    assert.throws(
      () => buildInstallPlan(createPlannerCatalog(), "blocked"),
      /chat-timeline-renderer/,
    );

    const overridePlan = buildInstallPlan(createPlannerCatalog(), "blocked", {
      allowConflicts: true,
    });
    assert.deepEqual(overridePlan.installCommands, [
      "paseo plugin add genodevelop/refined-chat",
      "paseo plugin add lthieu96/chat-polish",
    ]);
    assert.equal(overridePlan.overriddenConflicts.length, 1);
    assert.equal(overridePlan.overriddenConflicts[0]?.ruleId, "chat-timeline-renderer");
    assert.equal(overridePlan.overriddenConflicts[0]?.severity, "error");
  });

  it("allows warning overlaps and surfaces them in warnings", () => {
    const plan = buildInstallPlan(createPlannerCatalog(), "warning-only");
    assert.equal(plan.warnings.length, 1);
    assert.equal(plan.warnings[0]?.ruleId, "style-overlap");
    assert.equal(plan.warnings[0]?.severity, "warning");
    assert.deepEqual(plan.overriddenConflicts, []);
    assert.equal(plan.installCommands.length, 3);
  });

  it("rejects unsafe slugs and unsafe plugin IDs as defense in depth", () => {
    const maliciousSlug = createPlannerCatalog();
    const firstSlugPlugin = maliciousSlug.plugins[0];
    assert.ok(firstSlugPlugin);
    firstSlugPlugin.slug = "custyhs/advanced-markdown; echo pwned";
    assert.throws(() => buildInstallPlan(maliciousSlug, "clean"), /slug/i);

    const maliciousId = createPlannerCatalog();
    const firstIdPlugin = maliciousId.plugins[0];
    assert.ok(firstIdPlugin);
    firstIdPlugin.id = "advanced-markdown; rm -rf /";
    const firstProfile = maliciousId.profiles[0];
    assert.ok(firstProfile);
    firstProfile.pluginIds[0] = "advanced-markdown; rm -rf /";
    assert.throws(() => buildInstallPlan(maliciousId, "clean"), /id/i);
  });

  it("refuses to build a plan when a profile includes a plugin with modifiesPaseoChrome: true", () => {
    const catalog = createPlannerCatalog();
    catalog.profiles.push({
      id: "chrome-violator",
      name: "Chrome Violator",
      description: "Includes layout-changing plugin.",
      recommended: false,
      pluginIds: ["paseo-refined"],
    });
    assert.throws(
      () => buildInstallPlan(catalog, "chrome-violator"),
      /modifiesPaseoChrome/i,
    );
  });

  it("throws a clear error for an unknown profile", () => {
    assert.throws(
      () => buildInstallPlan(createPlannerCatalog(), "does-not-exist"),
      /Unknown profile "does-not-exist"/,
    );
  });
});
