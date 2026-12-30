export const PLATFORM_SUPPORT_VALUES = ["full", "fallback", "unsupported"] as const;
export type PlatformSupport = (typeof PLATFORM_SUPPORT_VALUES)[number];

export const PLUGIN_CATEGORIES = [
  "terminal",
  "chat-ui",
  "visual-explanation",
  "math-markdown",
  "side-panel",
  "layout",
] as const;
export type PluginCategory = (typeof PLUGIN_CATEGORIES)[number];

export const OPENGHOST_CAPABILITY_IDS = [
  "side-by-side-visuals",
  "interactive-charts",
  "interactive-tables",
  "diagrams",
  "latex-math",
  "fast-terminal",
  "clean-chat-typography",
  "step-by-step-code-viz",
  "image-region-annotation",
] as const;
export type OpenGhostCapabilityId = (typeof OPENGHOST_CAPABILITY_IDS)[number];

export const CAPABILITY_COVERAGE_LEVELS = ["full", "partial"] as const;
export type CapabilityCoverageLevel = (typeof CAPABILITY_COVERAGE_LEVELS)[number];

export const CAPABILITY_PRIORITIES = ["high", "medium"] as const;
export type CapabilityPriority = (typeof CAPABILITY_PRIORITIES)[number];

export const CONFLICT_SEVERITIES = ["error", "warning"] as const;
export type ConflictSeverity = (typeof CONFLICT_SEVERITIES)[number];

export interface PlatformMatrix {
  desktop: PlatformSupport;
  web: PlatformSupport;
  mobile: PlatformSupport;
}

export interface PluginEntry {
  id: string;
  name: string;
  slug: string;
  registryUrl: string;
  category: PluginCategory;
  summary: string;
  paseoApis: string[];
  platforms: PlatformMatrix;
  capabilities: Partial<Record<OpenGhostCapabilityId, CapabilityCoverageLevel>>;
  notes?: string;
}

export interface ConflictRule {
  id: string;
  severity: ConflictSeverity;
  pluginIds: string[];
  reason: string;
}

export interface PresetProfile {
  id: string;
  name: string;
  description: string;
  recommended: boolean;
  pluginIds: string[];
}

export interface CapabilityDefinition {
  id: OpenGhostCapabilityId;
  label: string;
  priority: CapabilityPriority;
  description: string;
}

export interface PluginCatalog {
  schemaVersion: 1;
  targetPaseoVersion: string;
  capabilities: CapabilityDefinition[];
  plugins: PluginEntry[];
  conflictRules: ConflictRule[];
  profiles: PresetProfile[];
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export interface ConflictFinding {
  ruleId: string;
  severity: ConflictSeverity;
  matchedPluginIds: string[];
  reason: string;
}

export type CapabilityStatus = "full" | "partial" | "gap";

export interface CapabilityCoverageEntry {
  id: OpenGhostCapabilityId;
  label: string;
  priority: CapabilityPriority;
  status: CapabilityStatus;
  coveredBy: string[];
}

export interface PlatformSummary {
  desktopReady: boolean;
  webReady: boolean;
  mobileHasUnsupportedPluginIds: string[];
}

export interface CoverageReport {
  profileId: string;
  profileName: string;
  capabilities: CapabilityCoverageEntry[];
  fullCount: number;
  partialCount: number;
  gapCount: number;
  totalCount: number;
  coveragePercent: number;
  gaps: OpenGhostCapabilityId[];
  highPriorityGaps: OpenGhostCapabilityId[];
  platformSummary: PlatformSummary;
}

export interface InstallPlan {
  profileId: string;
  profileName: string;
  warnings: ConflictFinding[];
  overriddenConflicts: ConflictFinding[];
  installCommands: string[];
  verifyCommand: "paseo plugin ls";
  uninstallCommands: string[];
  prerequisites: string[];
}
