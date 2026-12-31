import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it } from "node:test";
import { detectConflicts, evaluateCoverage } from "../../src/analyzer.ts";
import type { PluginCatalog } from "../../src/types.ts";
import { validateCatalog } from "../../src/validator.ts";

const ROOT_DIR = resolve(import.meta.dirname, "../..");
const CATALOG_PATH = resolve(ROOT_DIR, "presets/paseo-chalkblocks-catalog.json");
const EVALUATION_DOC_PATH = resolve(ROOT_DIR, "docs/PLUGIN_EVALUATION.md");
const README_PATH = resolve(ROOT_DIR, "README.md");
const CLI_PATH = resolve(ROOT_DIR, "src/cli.ts");

function readCatalog(): PluginCatalog {
  return JSON.parse(readFileSync(CATALOG_PATH, "utf8")) as PluginCatalog;
}

describe("real catalog and documentation integration", () => {
  it("validates presets/paseo-chalkblocks-catalog.json with zero errors, zero blocking conflicts, and no chrome-modifying plugins in profiles", () => {
    const catalog = readCatalog();
    assert.deepEqual(validateCatalog(catalog), { valid: true, errors: [] });

    const pluginsById = new Map(catalog.plugins.map((plugin) => [plugin.id, plugin]));
    for (const profile of catalog.profiles) {
      const conflicts = detectConflicts(catalog, profile.id);
      const blocking = conflicts.filter((item) => item.severity === "error");
      assert.deepEqual(
        blocking,
        [],
        `Expected zero blocking conflicts for profile "${profile.id}"`,
      );
      for (const pluginId of profile.pluginIds) {
        const plugin = pluginsById.get(pluginId);
        assert.equal(
          plugin?.modifiesPaseoChrome,
          false,
          `Expected profile "${profile.id}" plugin "${pluginId}" not to modify Paseo chrome`,
        );
      }
    }
  });

  it("reports exact visual capability coverage and platform readiness for all curated profiles", () => {
    const catalog = readCatalog();

    const recommended = evaluateCoverage(catalog, "recommended-ds-chat");
    assert.equal(recommended.fullCount, 6);
    assert.equal(recommended.partialCount, 0);
    assert.equal(recommended.gapCount, 2);
    assert.equal(recommended.totalCount, 8);
    assert.equal(recommended.coveragePercent, 75);
    assert.deepEqual(recommended.gaps, ["step-by-step-code-viz", "image-region-annotation"]);
    assert.deepEqual(recommended.highPriorityGaps, ["step-by-step-code-viz"]);
    assert.deepEqual(recommended.platformSummary, {
      desktopReady: true,
      webReady: true,
      mobileHasUnsupportedPluginIds: [],
    });

    const genui = evaluateCoverage(catalog, "inline-genui-chat");
    assert.equal(genui.fullCount, 5);
    assert.equal(genui.partialCount, 1);
    assert.equal(genui.gapCount, 2);
    assert.equal(genui.totalCount, 8);
    assert.equal(genui.coveragePercent, 69);
    assert.deepEqual(genui.platformSummary, {
      desktopReady: true,
      webReady: true,
      mobileHasUnsupportedPluginIds: ["markdown-styler"],
    });

    const minimal = evaluateCoverage(catalog, "minimal-inline-chat");
    assert.equal(minimal.fullCount, 5);
    assert.equal(minimal.partialCount, 1);
    assert.equal(minimal.gapCount, 2);
    assert.equal(minimal.totalCount, 8);
    assert.equal(minimal.coveragePercent, 69);
    assert.deepEqual(minimal.platformSummary, {
      desktopReady: true,
      webReady: true,
      mobileHasUnsupportedPluginIds: [],
    });
  });

  it("keeps docs/PLUGIN_EVALUATION.md and README.md synchronized with catalog slugs, conflict rules, profiles, and exact coverage metrics", () => {
    const catalog = readCatalog();
    const evalDoc = readFileSync(EVALUATION_DOC_PATH, "utf8");
    const readme = readFileSync(README_PATH, "utf8");

    for (const plugin of catalog.plugins) {
      assert.ok(
        evalDoc.includes(plugin.slug),
        `Expected docs/PLUGIN_EVALUATION.md to mention slug "${plugin.slug}"`,
      );
    }

    for (const rule of catalog.conflictRules) {
      assert.ok(
        evalDoc.includes(rule.id),
        `Expected docs/PLUGIN_EVALUATION.md to mention conflict rule "${rule.id}"`,
      );
    }

    for (const profile of catalog.profiles) {
      const report = evaluateCoverage(catalog, profile.id);
      const breakdown = `${report.fullCount} full, ${report.partialCount} partial, ${report.gapCount} gap / ${report.totalCount}`;
      const percent = `${report.coveragePercent}%`;

      assert.ok(evalDoc.includes(profile.id), `Expected PLUGIN_EVALUATION.md to mention "${profile.id}"`);
      assert.ok(evalDoc.includes(percent), `Expected PLUGIN_EVALUATION.md to mention "${percent}" for "${profile.id}"`);
      assert.ok(evalDoc.includes(breakdown), `Expected PLUGIN_EVALUATION.md to mention "${breakdown}" for "${profile.id}"`);

      assert.ok(readme.includes(profile.id), `Expected README.md to mention "${profile.id}"`);
      assert.ok(readme.includes(percent), `Expected README.md to mention "${percent}" for "${profile.id}"`);
      assert.ok(readme.includes(breakdown), `Expected README.md to mention "${breakdown}" for "${profile.id}"`);
    }
  });
});

describe("CLI end-to-end integration", () => {
  it("runs validate --json and exits 0 with valid: true", () => {
    const raw = execFileSync(process.execPath, [CLI_PATH, "validate", "--json"], {
      encoding: "utf8",
      cwd: ROOT_DIR,
    });
    const parsed = JSON.parse(raw) as { valid: boolean; errors: string[]; profileErrors: unknown[] };
    assert.equal(parsed.valid, true);
    assert.deepEqual(parsed.errors, []);
    assert.deepEqual(parsed.profileErrors, []);
  });

  it("runs report --json for all profiles and returns 3 profile entries", () => {
    const raw = execFileSync(process.execPath, [CLI_PATH, "report", "--json"], {
      encoding: "utf8",
      cwd: ROOT_DIR,
    });
    const parsed = JSON.parse(raw) as { profiles: Array<{ report: { profileId: string } }> };
    assert.deepEqual(
      parsed.profiles.map((entry) => entry.report.profileId),
      ["recommended-ds-chat", "inline-genui-chat", "minimal-inline-chat"],
    );
  });

  it("runs report --profile recommended-ds-chat --json and returns expected coverage, gaps, and warning", () => {
    const raw = execFileSync(
      process.execPath,
      [CLI_PATH, "report", "--profile", "recommended-ds-chat", "--json"],
      { encoding: "utf8", cwd: ROOT_DIR },
    );
    const parsed = JSON.parse(raw) as {
      report: { coveragePercent: number; gaps: string[] };
      conflicts: Array<{ ruleId: string; severity: string }>;
    };
    assert.equal(parsed.report.coveragePercent, 75);
    assert.deepEqual(parsed.report.gaps, ["step-by-step-code-viz", "image-region-annotation"]);
    assert.equal(parsed.conflicts.length, 1);
    assert.equal(parsed.conflicts[0]?.ruleId, "code-block-renderer-overlap");
    assert.equal(parsed.conflicts[0]?.severity, "warning");
  });

  it("runs plan --profile recommended-ds-chat --json and returns exact install and uninstall commands", () => {
    const raw = execFileSync(
      process.execPath,
      [CLI_PATH, "plan", "--profile", "recommended-ds-chat", "--json"],
      { encoding: "utf8", cwd: ROOT_DIR },
    );
    const parsed = JSON.parse(raw) as {
      installCommands: string[];
      verifyCommand: string;
      uninstallCommands: string[];
      overriddenConflicts: unknown[];
    };
    assert.deepEqual(parsed.installCommands, [
      "paseo plugin add zminds/graph-tables",
      "paseo plugin add run3134/artifacts",
      "paseo plugin add custyhs/advanced-markdown",
      "paseo plugin add genodevelop/refined-chat",
    ]);
    assert.equal(parsed.verifyCommand, "paseo plugin ls");
    assert.deepEqual(parsed.uninstallCommands, [
      "paseo plugin remove graph-tables",
      "paseo plugin remove artifacts",
      "paseo plugin remove advanced-markdown",
      "paseo plugin remove refined-chat",
    ]);
    assert.deepEqual(parsed.overriddenConflicts, []);
  });

  it("prints usage when --help is passed after a subcommand", () => {
    const output = execFileSync(process.execPath, [CLI_PATH, "plan", "--help"], {
      encoding: "utf8",
      cwd: ROOT_DIR,
    });
    assert.ok(output.includes("Usage: node src/cli.ts"));
  });

  it("exits non-zero for missing --profile, unknown command, and unknown profile", () => {
    for (const [args, expectedText] of [
      [["plan"], "requires --profile"],
      [["bogus"], "Unknown command: bogus"],
      [["plan", "--profile", "nonexistent"], 'Unknown profile "nonexistent"'],
    ] as const) {
      assert.throws(
        () =>
          execFileSync(process.execPath, [CLI_PATH, ...args], {
            encoding: "utf8",
            cwd: ROOT_DIR,
            stdio: "pipe",
          }),
        (error: unknown) => {
          const execError = error as { status?: number; stderr?: string };
          return (
            execError.status !== 0 &&
            typeof execError.stderr === "string" &&
            execError.stderr.includes(expectedText)
          );
        },
      );
    }
  });
});
