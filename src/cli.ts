import { readFileSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { detectConflicts, evaluateCoverage } from "./analyzer.ts";
import { buildInstallPlan } from "./planner.ts";
import type { ConflictFinding, CoverageReport, PluginCatalog } from "./types.ts";
import { validateCatalog } from "./validator.ts";

const DEFAULT_CATALOG_PATH = fileURLToPath(
  new URL("../presets/paseo-chalkblocks-catalog.json", import.meta.url),
);

interface ParsedArgs {
  command: string | undefined;
  catalogPath: string;
  profileId: string | undefined;
  json: boolean;
  allowConflicts: boolean;
}

function parseArgs(argv: string[]): ParsedArgs {
  const command = argv[0];
  let catalogPath = DEFAULT_CATALOG_PATH;
  let profileId: string | undefined;
  let json = false;
  let allowConflicts = false;

  for (let i = 1; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      return { command: "--help", catalogPath, profileId, json, allowConflicts };
    } else if (arg === "--json") {
      json = true;
    } else if (arg === "--allow-conflicts") {
      allowConflicts = true;
    } else if (arg === "--catalog") {
      const value = argv[i + 1];
      if (!value || value.startsWith("--")) {
        throw new Error("Missing value for --catalog.");
      }
      catalogPath = resolve(value);
      i += 1;
    } else if (arg === "--profile") {
      const value = argv[i + 1];
      if (!value || value.startsWith("--")) {
        throw new Error("Missing value for --profile.");
      }
      profileId = value;
      i += 1;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return { command, catalogPath, profileId, json, allowConflicts };
}

function loadCatalog(catalogPath: string): unknown {
  const content = readFileSync(catalogPath, "utf8");
  return JSON.parse(content) as unknown;
}

function formatCoverageText(report: CoverageReport, conflicts: ConflictFinding[]): string {
  const lines: string[] = [];
  lines.push(`Profile: ${report.profileName} (${report.profileId})`);
  lines.push(
    `Coverage: ${report.coveragePercent}% (${report.fullCount} full, ${report.partialCount} partial, ${report.gapCount} gap / ${report.totalCount} total)`,
  );
  lines.push(
    `Platforms: desktop=${report.platformSummary.desktopReady ? "ready" : "issues"}, web=${report.platformSummary.webReady ? "ready" : "issues"}, mobileUnsupported=[${report.platformSummary.mobileHasUnsupportedPluginIds.join(", ")}]`,
  );

  if (conflicts.length === 0) {
    lines.push("Conflicts: none");
  } else {
    lines.push("Conflicts:");
    for (const conflict of conflicts) {
      lines.push(
        `  - [${conflict.severity}] ${conflict.ruleId} (${conflict.matchedPluginIds.join(", ")}): ${conflict.reason}`,
      );
    }
  }

  lines.push("Capabilities:");
  for (const cap of report.capabilities) {
    const by = cap.coveredBy.length > 0 ? ` [${cap.coveredBy.join(", ")}]` : "";
    lines.push(`  - ${cap.status.padEnd(7)} ${cap.id} (${cap.priority})${by}`);
  }

  if (report.highPriorityGaps.length > 0) {
    lines.push(`High-priority gaps: ${report.highPriorityGaps.join(", ")}`);
  }

  return lines.join("\n");
}

function printUsage(): string {
  return [
    "Usage: node src/cli.ts <command> [options]",
    "",
    "Commands:",
    "  validate [--catalog <path>] [--json]",
    "  report [--profile <id>] [--catalog <path>] [--json]",
    "  plan --profile <id> [--catalog <path>] [--allow-conflicts] [--json]",
  ].join("\n");
}

export function runCli(argv: string[]): { exitCode: number; stdout: string; stderr: string } {
  let parsed: ParsedArgs;
  try {
    parsed = parseArgs(argv);
  } catch (error) {
    return {
      exitCode: 1,
      stdout: "",
      stderr: `${error instanceof Error ? error.message : String(error)}\n${printUsage()}\n`,
    };
  }

  if (!parsed.command || parsed.command === "--help" || parsed.command === "-h") {
    return { exitCode: 0, stdout: `${printUsage()}\n`, stderr: "" };
  }

  let rawCatalog: unknown;
  try {
    rawCatalog = loadCatalog(parsed.catalogPath);
  } catch (error) {
    return {
      exitCode: 1,
      stdout: "",
      stderr: `Failed to load catalog at ${parsed.catalogPath}: ${error instanceof Error ? error.message : String(error)}\n`,
    };
  }

  const validation = validateCatalog(rawCatalog);

  if (parsed.command === "validate") {
    if (!validation.valid) {
      return {
        exitCode: 1,
        stdout: parsed.json ? `${JSON.stringify({ ...validation, profileErrors: [] }, null, 2)}\n` : "",
        stderr: parsed.json ? "" : `Catalog invalid:\n${validation.errors.map((e) => `  - ${e}`).join("\n")}\n`,
      };
    }

    const catalog = rawCatalog as PluginCatalog;
    const profileErrors: Array<{ profileId: string; ruleId: string; matchedPluginIds: string[]; reason: string }> = [];
    for (const profile of catalog.profiles) {
      const conflicts = detectConflicts(catalog, profile.id);
      for (const conflict of conflicts) {
        if (conflict.severity === "error") {
          profileErrors.push({
            profileId: profile.id,
            ruleId: conflict.ruleId,
            matchedPluginIds: conflict.matchedPluginIds,
            reason: conflict.reason,
          });
        }
      }
    }

    const valid = profileErrors.length === 0;
    if (parsed.json) {
      return {
        exitCode: valid ? 0 : 1,
        stdout: `${JSON.stringify({ valid, errors: validation.errors, profileErrors }, null, 2)}\n`,
        stderr: "",
      };
    }

    if (!valid) {
      const lines = profileErrors.map(
        (e) => `  - Profile "${e.profileId}" conflict "${e.ruleId}" (${e.matchedPluginIds.join(", ")}): ${e.reason}`,
      );
      return {
        exitCode: 1,
        stdout: "",
        stderr: `Blocking profile conflicts found:\n${lines.join("\n")}\n`,
      };
    }

    return {
      exitCode: 0,
      stdout: `Catalog valid (${catalog.plugins.length} plugins, ${catalog.profiles.length} profiles, ${catalog.conflictRules.length} conflict rules, 0 blocking profile conflicts).\n`,
      stderr: "",
    };
  }

  if (!validation.valid) {
    return {
      exitCode: 1,
      stdout: "",
      stderr: `Catalog invalid:\n${validation.errors.map((e) => `  - ${e}`).join("\n")}\n`,
    };
  }

  const catalog = rawCatalog as PluginCatalog;

  if (parsed.command === "report") {
    try {
      const targets = parsed.profileId
        ? [parsed.profileId]
        : catalog.profiles.map((p) => p.id);

      const entries = targets.map((id) => ({
        report: evaluateCoverage(catalog, id),
        conflicts: detectConflicts(catalog, id),
      }));

      if (parsed.json) {
        const payload = parsed.profileId ? entries[0] : { profiles: entries };
        return { exitCode: 0, stdout: `${JSON.stringify(payload, null, 2)}\n`, stderr: "" };
      }

      const output = entries
        .map(({ report, conflicts }) => formatCoverageText(report, conflicts))
        .join("\n\n---\n\n");
      return { exitCode: 0, stdout: `${output}\n`, stderr: "" };
    } catch (error) {
      return {
        exitCode: 1,
        stdout: "",
        stderr: `${error instanceof Error ? error.message : String(error)}\n`,
      };
    }
  }

  if (parsed.command === "plan") {
    if (!parsed.profileId) {
      return {
        exitCode: 1,
        stdout: "",
        stderr: `Command "plan" requires --profile <id>.\n${printUsage()}\n`,
      };
    }

    try {
      const plan = buildInstallPlan(catalog, parsed.profileId, {
        allowConflicts: parsed.allowConflicts,
      });

      if (parsed.json) {
        return { exitCode: 0, stdout: `${JSON.stringify(plan, null, 2)}\n`, stderr: "" };
      }

      const lines: string[] = [
        `Dry-Run Install Plan: ${plan.profileName} (${plan.profileId})`,
        "",
        "Prerequisites:",
        ...plan.prerequisites.map((p) => `  - ${p}`),
      ];

      if (plan.warnings.length > 0) {
        lines.push("", "Warnings:");
        for (const warning of plan.warnings) {
          lines.push(
            `  - [${warning.severity}] ${warning.ruleId} (${warning.matchedPluginIds.join(", ")}): ${warning.reason}`,
          );
        }
      }

      if (plan.overriddenConflicts.length > 0) {
        lines.push("", "Overridden blocking conflicts (--allow-conflicts):");
        for (const conflict of plan.overriddenConflicts) {
          lines.push(
            `  - [${conflict.severity}] ${conflict.ruleId} (${conflict.matchedPluginIds.join(", ")}): ${conflict.reason}`,
          );
        }
      }

      lines.push(
        "",
        "Install commands (run manually only if you trust the sources):",
        ...plan.installCommands.map((cmd) => `  ${cmd}`),
        "",
        "Verify:",
        `  ${plan.verifyCommand}`,
        "",
        "Rollback (verify actual daemon IDs via `paseo plugin ls` first):",
        ...plan.uninstallCommands.map((cmd) => `  ${cmd}`),
      );

      return { exitCode: 0, stdout: `${lines.join("\n")}\n`, stderr: "" };
    } catch (error) {
      return {
        exitCode: 1,
        stdout: "",
        stderr: `${error instanceof Error ? error.message : String(error)}\n`,
      };
    }
  }

  return {
    exitCode: 1,
    stdout: "",
    stderr: `Unknown command: ${parsed.command}\n${printUsage()}\n`,
  };
}

function resolveRealPath(pathValue: string): string {
  try {
    return realpathSync(pathValue);
  } catch {
    return resolve(pathValue);
  }
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  resolveRealPath(process.argv[1]) === resolveRealPath(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  const result = runCli(process.argv.slice(2));
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exitCode = result.exitCode;
}
