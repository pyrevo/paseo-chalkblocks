import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { detectConflicts, evaluateCoverage } from "../../src/analyzer.ts";
import type { PluginCatalog } from "../../src/types.ts";

function createFixtureCatalog(): PluginCatalog {
  return {
    schemaVersion: 1,
    targetPaseoVersion: ">=0.23.2",
    capabilities: [
      {
        id: "side-by-side-visuals",
        label: "Side-by-side visuals",
        priority: "high",
        description: "Visual explanations displayed beside chat.",
      },
      {
        id: "interactive-charts",
        label: "Interactive charts",
        priority: "high",
        description: "Charts rendered from agent outputs.",
      },
      {
        id: "clean-chat-typography",
        label: "Clean chat typography",
        priority: "medium",
        description: "Readable conversation typography and tool cards.",
      },
      {
        id: "step-by-step-code-viz",
        label: "Step-by-step code visualization",
        priority: "high",
        description: "Line-by-line execution and memory visualization.",
      },
    ],
    plugins: [
      {
        id: "graph-tables",
        name: "Graph & Tables",
        slug: "zminds/graph-tables",
        registryUrl: "https://paseo.sh/plugins/zminds/graph-tables",
        category: "visual-explanation",
        summary: "Charts and interactive tables.",
        paseoApis: ["addCodeBlockRenderer"],
        modifiesPaseoChrome: false,
        platforms: { desktop: "full", web: "full", mobile: "fallback" },
        capabilities: {
          "interactive-charts": "full",
          "side-by-side-visuals": "partial",
        },
      },
      {
        id: "artifacts",
        name: "Artifacts",
        slug: "run3134/artifacts",
        registryUrl: "https://paseo.sh/plugins/run3134/artifacts",
        category: "side-panel",
        summary: "Dedicated side panel beside chat.",
        paseoApis: ["addWorkspacePanel"],
        modifiesPaseoChrome: false,
        platforms: { desktop: "full", web: "full", mobile: "fallback" },
        capabilities: {
          "side-by-side-visuals": "full",
          "interactive-charts": "partial",
        },
      },
      {
        id: "refined-chat",
        name: "Refined Chat",
        slug: "genodevelop/refined-chat",
        registryUrl: "https://paseo.sh/plugins/genodevelop/refined-chat",
        category: "chat-ui",
        summary: "Chat typography and tool cards.",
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
        summary: "Alternative chat polish plugin.",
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
        summary: "CSS stylesheet injection for Markdown.",
        paseoApis: ["client/web"],
        modifiesPaseoChrome: false,
        platforms: { desktop: "full", web: "full", mobile: "unsupported" },
        capabilities: { "clean-chat-typography": "partial" },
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
        reason: "Overlapping typography styles.",
      },
    ],
    profiles: [
      {
        id: "clean",
        name: "Clean",
        description: "No conflicts.",
        recommended: true,
        pluginIds: ["graph-tables", "artifacts", "refined-chat"],
      },
      {
        id: "conflicting",
        name: "Conflicting",
        description: "Has error and warning conflicts.",
        recommended: false,
        pluginIds: ["refined-chat", "chat-polish", "markdown-styler"],
      },
    ],
  };
}

describe("detectConflicts", () => {
  it("returns an empty array for a conflict-free profile", () => {
    const conflicts = detectConflicts(createFixtureCatalog(), "clean");
    assert.deepEqual(conflicts, []);
  });

  it("detects both blocking error conflicts and warning overlaps", () => {
    const conflicts = detectConflicts(createFixtureCatalog(), "conflicting");
    assert.deepEqual(conflicts, [
      {
        ruleId: "chat-timeline-renderer",
        severity: "error",
        matchedPluginIds: ["refined-chat", "chat-polish"],
        reason: "Competing timeline transformers.",
      },
      {
        ruleId: "style-overlap",
        severity: "warning",
        matchedPluginIds: ["refined-chat", "markdown-styler"],
        reason: "Overlapping typography styles.",
      },
    ]);
  });

  it("throws a clear error for an unknown profileId", () => {
    assert.throws(
      () => detectConflicts(createFixtureCatalog(), "missing-profile"),
      /Unknown profile "missing-profile"/,
    );
  });

  it("deduplicates rule pluginIds so a single plugin cannot conflict with itself", () => {
    const catalog = createFixtureCatalog();
    catalog.conflictRules.push({
      id: "self-dup",
      severity: "error",
      pluginIds: ["artifacts", "artifacts"],
      reason: "Malformed rule with duplicate ID.",
    });
    assert.deepEqual(detectConflicts(catalog, "clean"), []);
  });
});

describe("evaluateCoverage", () => {
  it("computes full, partial, and gap levels, percentage, gaps, and platform summary", () => {
    const report = evaluateCoverage(createFixtureCatalog(), "clean");

    assert.equal(report.profileId, "clean");
    assert.equal(report.profileName, "Clean");
    assert.equal(report.fullCount, 3);
    assert.equal(report.partialCount, 0);
    assert.equal(report.gapCount, 1);
    assert.equal(report.totalCount, 4);
    assert.equal(report.coveragePercent, 75);
    assert.deepEqual(report.gaps, ["step-by-step-code-viz"]);
    assert.deepEqual(report.highPriorityGaps, ["step-by-step-code-viz"]);
    assert.deepEqual(report.platformSummary, {
      desktopReady: true,
      webReady: true,
      mobileHasUnsupportedPluginIds: [],
    });

    const sideBySide = report.capabilities.find((c) => c.id === "side-by-side-visuals");
    assert.deepEqual(sideBySide, {
      id: "side-by-side-visuals",
      label: "Side-by-side visuals",
      priority: "high",
      status: "full",
      coveredBy: ["graph-tables", "artifacts"],
    });
  });

  it("counts partial coverage as 0.5 and reports mobile-unsupported plugins", () => {
    const report = evaluateCoverage(createFixtureCatalog(), "conflicting");
    // clean-chat-typography is full (1), other 3 are gap (0) -> 1/4 = 25%
    assert.equal(report.coveragePercent, 25);
    assert.deepEqual(report.highPriorityGaps, [
      "side-by-side-visuals",
      "interactive-charts",
      "step-by-step-code-viz",
    ]);
    assert.deepEqual(report.platformSummary, {
      desktopReady: true,
      webReady: true,
      mobileHasUnsupportedPluginIds: ["markdown-styler"],
    });

    const catalog = createFixtureCatalog();
    catalog.profiles.push({
      id: "partial-only",
      name: "Partial Only",
      description: "One partial capability.",
      recommended: false,
      pluginIds: ["markdown-styler"],
    });
    const partialReport = evaluateCoverage(catalog, "partial-only");
    assert.equal(partialReport.fullCount, 0);
    assert.equal(partialReport.partialCount, 1);
    assert.equal(partialReport.gapCount, 3);
    assert.equal(partialReport.coveragePercent, 13);
  });

  it("throws a clear error for an unknown profileId", () => {
    assert.throws(
      () => evaluateCoverage(createFixtureCatalog(), "missing-profile"),
      /Unknown profile "missing-profile"/,
    );
  });
});
