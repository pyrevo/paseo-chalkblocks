import {
  CAPABILITY_COVERAGE_LEVELS,
  CAPABILITY_PRIORITIES,
  CONFLICT_SEVERITIES,
  OPENGHOST_CAPABILITY_IDS,
  PLATFORM_SUPPORT_VALUES,
  PLUGIN_CATEGORIES,
  type ValidationResult,
} from "./types.ts";

export const SAFE_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/;

export const SAFE_SLUG_PATTERN =
  /^[a-zA-Z0-9][a-zA-Z0-9._-]*\/[a-zA-Z0-9][a-zA-Z0-9._-]*$/;

const REQUIRED_PLATFORMS = ["desktop", "web", "mobile"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isValidHttpsUrl(value: unknown): boolean {
  if (!isNonEmptyString(value)) return false;
  if (value !== value.trim()) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && parsed.username === "" && parsed.password === "";
  } catch {
    return false;
  }
}

export function isValidId(id: unknown): id is string {
  return typeof id === "string" && SAFE_ID_PATTERN.test(id);
}

export function isValidSlug(slug: unknown): slug is string {
  return typeof slug === "string" && SAFE_SLUG_PATTERN.test(slug);
}

export function validateCatalog(raw: unknown): ValidationResult {
  const errors: string[] = [];

  if (!isRecord(raw)) {
    return { valid: false, errors: ["Catalog root must be a plain object."] };
  }

  if (raw.schemaVersion !== 1) {
    errors.push(`schemaVersion must be 1, received ${String(raw.schemaVersion)}.`);
  }

  if (!isNonEmptyString(raw.targetPaseoVersion)) {
    errors.push("targetPaseoVersion must be a non-empty string.");
  }

  const capabilities = raw.capabilities;
  const plugins = raw.plugins;
  const conflictRules = raw.conflictRules;
  const profiles = raw.profiles;

  if (!Array.isArray(capabilities)) {
    errors.push("capabilities must be an array.");
  }
  if (!Array.isArray(plugins)) {
    errors.push("plugins must be an array.");
  }
  if (!Array.isArray(conflictRules)) {
    errors.push("conflictRules must be an array.");
  }
  if (!Array.isArray(profiles)) {
    errors.push("profiles must be an array.");
  }

  if (errors.length > 0 && (!Array.isArray(capabilities) || !Array.isArray(plugins) || !Array.isArray(conflictRules) || !Array.isArray(profiles))) {
    return { valid: false, errors };
  }

  const knownCapabilityIds = new Set<string>();
  const validCapabilityIds = new Set<string>(OPENGHOST_CAPABILITY_IDS);
  const validPriorities = new Set<string>(CAPABILITY_PRIORITIES);

  for (const [index, entry] of (capabilities as unknown[]).entries()) {
    if (!isRecord(entry)) {
      errors.push(`capabilities[${index}] must be an object.`);
      continue;
    }
    if (!isNonEmptyString(entry.id) || !validCapabilityIds.has(entry.id)) {
      errors.push(`capabilities[${index}].id is invalid: ${String(entry.id)}.`);
      continue;
    }
    if (knownCapabilityIds.has(entry.id)) {
      errors.push(`Duplicate capability ID: ${entry.id}.`);
      continue;
    }
    knownCapabilityIds.add(entry.id);

    if (!isNonEmptyString(entry.label)) {
      errors.push(`capabilities[${index}].label must be a non-empty string.`);
    }
    if (!isNonEmptyString(entry.priority) || !validPriorities.has(entry.priority)) {
      errors.push(`capabilities[${index}].priority must be high or medium.`);
    }
    if (!isNonEmptyString(entry.description)) {
      errors.push(`capabilities[${index}].description must be a non-empty string.`);
    }
  }

  const knownPluginIds = new Set<string>();
  const chromeModifyingPluginIds = new Set<string>();
  const knownPluginSlugs = new Set<string>();
  const validCategories = new Set<string>(PLUGIN_CATEGORIES);
  const validPlatformValues = new Set<string>(PLATFORM_SUPPORT_VALUES);
  const validCoverageLevels = new Set<string>(CAPABILITY_COVERAGE_LEVELS);

  for (const [index, entry] of (plugins as unknown[]).entries()) {
    if (!isRecord(entry)) {
      errors.push(`plugins[${index}] must be an object.`);
      continue;
    }
    const label = isNonEmptyString(entry.id) ? `plugins[${entry.id}]` : `plugins[${index}]`;

    if (!isValidId(entry.id)) {
      errors.push(`${label}.id is invalid (${String(entry.id)}). Expected safe identifier.`);
    } else if (knownPluginIds.has(entry.id)) {
      errors.push(`Duplicate plugin ID: ${entry.id}.`);
    } else {
      knownPluginIds.add(entry.id);
    }

    if (!isNonEmptyString(entry.name)) {
      errors.push(`${label}.name must be a non-empty string.`);
    }

    if (!isValidSlug(entry.slug)) {
      errors.push(
        `${label}.slug is invalid (${String(entry.slug)}). Expected safe owner/repo format.`,
      );
    } else if (knownPluginSlugs.has(entry.slug)) {
      errors.push(`Duplicate plugin slug: ${entry.slug}.`);
    } else {
      knownPluginSlugs.add(entry.slug);
    }

    if (!isValidHttpsUrl(entry.registryUrl)) {
      errors.push(`${label}.registryUrl must be a valid https URL.`);
    }

    if (!isNonEmptyString(entry.category) || !validCategories.has(entry.category)) {
      errors.push(`${label}.category is invalid: ${String(entry.category)}.`);
    }

    if (!isNonEmptyString(entry.summary)) {
      errors.push(`${label}.summary must be a non-empty string.`);
    }

    if (
      !Array.isArray(entry.paseoApis) ||
      entry.paseoApis.length === 0 ||
      !entry.paseoApis.every(isNonEmptyString)
    ) {
      errors.push(`${label}.paseoApis must be a non-empty array of non-empty strings.`);
    }

    if (typeof entry.modifiesPaseoChrome !== "boolean") {
      errors.push(`${label}.modifiesPaseoChrome must be a boolean.`);
    } else if (entry.modifiesPaseoChrome && isValidId(entry.id)) {
      chromeModifyingPluginIds.add(entry.id);
    }

    if (!isRecord(entry.platforms)) {
      errors.push(`${label}.platforms must be an object.`);
    } else {
      for (const platform of REQUIRED_PLATFORMS) {
        const value = entry.platforms[platform];
        if (typeof value !== "string" || !validPlatformValues.has(value)) {
          errors.push(
            `${label}.platforms.${platform} must be one of ${PLATFORM_SUPPORT_VALUES.join(", ")}.`,
          );
        }
      }
    }

    if (!isRecord(entry.capabilities)) {
      errors.push(`${label}.capabilities must be an object.`);
    } else {
      for (const [capId, level] of Object.entries(entry.capabilities)) {
        if (!knownCapabilityIds.has(capId)) {
          errors.push(`${label}.capabilities references unknown capability ID: ${capId}.`);
        }
        if (typeof level !== "string" || !validCoverageLevels.has(level)) {
          errors.push(
            `${label}.capabilities.${capId} must be one of ${CAPABILITY_COVERAGE_LEVELS.join(", ")}.`,
          );
        }
      }
    }

    if (entry.notes !== undefined && typeof entry.notes !== "string") {
      errors.push(`${label}.notes must be a string when provided.`);
    }
  }

  const knownRuleIds = new Set<string>();
  const validSeverities = new Set<string>(CONFLICT_SEVERITIES);

  for (const [index, rule] of (conflictRules as unknown[]).entries()) {
    if (!isRecord(rule)) {
      errors.push(`conflictRules[${index}] must be an object.`);
      continue;
    }
    const label = isNonEmptyString(rule.id) ? `conflictRules[${rule.id}]` : `conflictRules[${index}]`;

    if (!isValidId(rule.id)) {
      errors.push(`${label}.id is invalid (${String(rule.id)}). Expected safe identifier.`);
    } else if (knownRuleIds.has(rule.id)) {
      errors.push(`Duplicate conflict rule ID: ${rule.id}.`);
    } else {
      knownRuleIds.add(rule.id);
    }

    if (!isNonEmptyString(rule.severity) || !validSeverities.has(rule.severity)) {
      errors.push(`${label}.severity must be error or warning.`);
    }

    if (!isNonEmptyString(rule.reason)) {
      errors.push(`${label}.reason must be a non-empty string.`);
    }

    if (!Array.isArray(rule.pluginIds) || rule.pluginIds.length < 2) {
      errors.push(`${label}.pluginIds must contain at least 2 plugin IDs.`);
    } else {
      const seenRulePlugins = new Set<string>();
      for (const pluginId of rule.pluginIds) {
        if (!isNonEmptyString(pluginId) || !knownPluginIds.has(pluginId)) {
          errors.push(`${label}.pluginIds references unknown plugin ID: ${String(pluginId)}.`);
        } else if (seenRulePlugins.has(pluginId)) {
          errors.push(`${label}.pluginIds contains duplicate plugin ID: ${pluginId}.`);
        } else {
          seenRulePlugins.add(pluginId);
        }
      }
    }
  }

  const knownProfileIds = new Set<string>();

  for (const [index, profile] of (profiles as unknown[]).entries()) {
    if (!isRecord(profile)) {
      errors.push(`profiles[${index}] must be an object.`);
      continue;
    }
    const label = isNonEmptyString(profile.id) ? `profiles[${profile.id}]` : `profiles[${index}]`;

    if (!isValidId(profile.id)) {
      errors.push(`${label}.id is invalid (${String(profile.id)}). Expected safe identifier.`);
    } else if (knownProfileIds.has(profile.id)) {
      errors.push(`Duplicate profile ID: ${profile.id}.`);
    } else {
      knownProfileIds.add(profile.id);
    }

    if (!isNonEmptyString(profile.name)) {
      errors.push(`${label}.name must be a non-empty string.`);
    }

    if (!isNonEmptyString(profile.description)) {
      errors.push(`${label}.description must be a non-empty string.`);
    }

    if (typeof profile.recommended !== "boolean") {
      errors.push(`${label}.recommended must be a boolean.`);
    }

    if (!Array.isArray(profile.pluginIds) || profile.pluginIds.length === 0) {
      errors.push(`${label}.pluginIds must be a non-empty array.`);
    } else {
      const seenProfilePlugins = new Set<string>();
      for (const pluginId of profile.pluginIds) {
        if (!isNonEmptyString(pluginId) || !knownPluginIds.has(pluginId)) {
          errors.push(`${label}.pluginIds references unknown plugin ID: ${String(pluginId)}.`);
        } else if (seenProfilePlugins.has(pluginId)) {
          errors.push(`${label}.pluginIds contains duplicate plugin ID: ${pluginId}.`);
        } else {
          seenProfilePlugins.add(pluginId);
          if (chromeModifyingPluginIds.has(pluginId)) {
            errors.push(
              `${label}.pluginIds includes plugin "${pluginId}" with modifiesPaseoChrome: true (out of scope for in-chat rendering).`,
            );
          }
        }
      }
    }
  }

  return { valid: errors.length === 0, errors };
}
