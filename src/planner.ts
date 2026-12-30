import { detectConflicts } from "./analyzer.ts";
import type { InstallPlan, PluginCatalog } from "./types.ts";
import { isValidId, isValidSlug, validateCatalog } from "./validator.ts";

export interface BuildInstallPlanOptions {
  allowConflicts?: boolean;
}

const DEFAULT_PREREQUISITES = [
  "Ensure Paseo daemon and app meet the catalog target version.",
  "Confirm pluginsEnabled is true in Paseo settings or <daemon-home>/config.json before installing (plugins are trusted, unsandboxed code).",
  "Run `paseo reload --json` if you changed pluginsEnabled in config.json.",
];

export function buildInstallPlan(
  catalog: PluginCatalog,
  profileId: string,
  options: BuildInstallPlanOptions = {},
): InstallPlan {
  const validation = validateCatalog(catalog);
  if (!validation.valid) {
    throw new Error(`Invalid catalog: ${validation.errors.join(" ")}`);
  }

  const profile = catalog.profiles.find((item) => item.id === profileId);
  if (!profile) {
    throw new Error(`Unknown profile "${profileId}".`);
  }

  const findings = detectConflicts(catalog, profileId);
  const errors = findings.filter((item) => item.severity === "error");
  const warnings = findings.filter((item) => item.severity === "warning");

  if (errors.length > 0 && !options.allowConflicts) {
    const ruleIds = errors.map((item) => item.ruleId).join(", ");
    throw new Error(
      `Profile "${profileId}" has blocking conflict(s): ${ruleIds}. Pass allowConflicts to override.`,
    );
  }

  const pluginsById = new Map(catalog.plugins.map((plugin) => [plugin.id, plugin]));
  const installCommands: string[] = [];
  const uninstallCommands: string[] = [];

  for (const pluginId of profile.pluginIds) {
    const plugin = pluginsById.get(pluginId);
    if (!plugin) {
      throw new Error(`Profile "${profileId}" references unknown plugin "${pluginId}".`);
    }
    if (plugin.modifiesPaseoChrome) {
      throw new Error(
        `Plugin "${plugin.id}" has modifiesPaseoChrome: true and is excluded from in-chat plans.`,
      );
    }
    if (!isValidId(plugin.id)) {
      throw new Error(`Unsafe plugin ID: ${plugin.id}.`);
    }
    if (!isValidSlug(plugin.slug)) {
      throw new Error(`Unsafe registry slug for plugin "${plugin.id}": ${plugin.slug}.`);
    }
    installCommands.push(`paseo plugin add ${plugin.slug}`);
    uninstallCommands.push(`paseo plugin remove ${plugin.id}`);
  }

  return {
    profileId: profile.id,
    profileName: profile.name,
    warnings,
    overriddenConflicts: errors,
    installCommands,
    verifyCommand: "paseo plugin ls",
    uninstallCommands,
    prerequisites: [...DEFAULT_PREREQUISITES, `Target Paseo version: ${catalog.targetPaseoVersion}.`],
  };
}
