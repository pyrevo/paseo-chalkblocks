import type {
  CapabilityCoverageEntry,
  CapabilityStatus,
  ConflictFinding,
  CoverageReport,
  OpenGhostCapabilityId,
  PluginCatalog,
  PluginEntry,
  PresetProfile,
} from "./types.ts";

function resolveProfile(catalog: PluginCatalog, profileId: string): PresetProfile {
  const profile = catalog.profiles.find((item) => item.id === profileId);
  if (!profile) {
    throw new Error(`Unknown profile "${profileId}".`);
  }
  return profile;
}

function resolveProfilePlugins(catalog: PluginCatalog, profile: PresetProfile): PluginEntry[] {
  const byId = new Map(catalog.plugins.map((plugin) => [plugin.id, plugin]));
  return profile.pluginIds.map((pluginId) => {
    const plugin = byId.get(pluginId);
    if (!plugin) {
      throw new Error(`Profile "${profile.id}" references unknown plugin "${pluginId}".`);
    }
    return plugin;
  });
}

export function detectConflicts(catalog: PluginCatalog, profileId: string): ConflictFinding[] {
  const profile = resolveProfile(catalog, profileId);
  const included = new Set(profile.pluginIds);
  const findings: ConflictFinding[] = [];

  for (const rule of catalog.conflictRules) {
    const matchedPluginIds = [...new Set(rule.pluginIds)].filter((pluginId) =>
      included.has(pluginId),
    );
    if (matchedPluginIds.length >= 2) {
      findings.push({
        ruleId: rule.id,
        severity: rule.severity,
        matchedPluginIds,
        reason: rule.reason,
      });
    }
  }

  return findings;
}

export function evaluateCoverage(catalog: PluginCatalog, profileId: string): CoverageReport {
  const profile = resolveProfile(catalog, profileId);
  const plugins = resolveProfilePlugins(catalog, profile);

  const capabilities: CapabilityCoverageEntry[] = [];
  let fullCount = 0;
  let partialCount = 0;
  let gapCount = 0;
  const gaps: OpenGhostCapabilityId[] = [];
  const highPriorityGaps: OpenGhostCapabilityId[] = [];

  for (const cap of catalog.capabilities) {
    const coveredBy: string[] = [];
    let status: CapabilityStatus = "gap";

    for (const plugin of plugins) {
      const level = plugin.capabilities[cap.id];
      if (!level) continue;
      coveredBy.push(plugin.id);
      if (level === "full") {
        status = "full";
      } else if (status === "gap") {
        status = "partial";
      }
    }

    if (status === "full") {
      fullCount += 1;
    } else if (status === "partial") {
      partialCount += 1;
    } else {
      gapCount += 1;
      gaps.push(cap.id);
      if (cap.priority === "high") {
        highPriorityGaps.push(cap.id);
      }
    }

    capabilities.push({
      id: cap.id,
      label: cap.label,
      priority: cap.priority,
      status,
      coveredBy,
    });
  }

  const totalCount = catalog.capabilities.length;
  const coveragePercent =
    totalCount === 0 ? 0 : Math.round(((fullCount + partialCount * 0.5) / totalCount) * 100);

  const desktopReady = plugins.every((plugin) => plugin.platforms.desktop !== "unsupported");
  const webReady = plugins.every((plugin) => plugin.platforms.web !== "unsupported");
  const mobileHasUnsupportedPluginIds = plugins
    .filter((plugin) => plugin.platforms.mobile === "unsupported")
    .map((plugin) => plugin.id);

  return {
    profileId: profile.id,
    profileName: profile.name,
    capabilities,
    fullCount,
    partialCount,
    gapCount,
    totalCount,
    coveragePercent,
    gaps,
    highPriorityGaps,
    platformSummary: {
      desktopReady,
      webReady,
      mobileHasUnsupportedPluginIds,
    },
  };
}
