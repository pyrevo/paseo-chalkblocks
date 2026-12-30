import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PluginCatalog } from "../../src/types.ts";
import { validateCatalog } from "../../src/validator.ts";

function createValidCatalog(): PluginCatalog {
  return {
    schemaVersion: 1,
    targetPaseoVersion: ">=0.23.2",
    capabilities: [
      {
        id: "diagrams",
        label: "Diagrams",
        priority: "high",
        description: "Workflow and architecture diagrams inline in chat.",
      },
      {
        id: "side-by-side-visuals",
        label: "Side-by-side visuals",
        priority: "high",
        description: "Visual explanations displayed beside chat.",
      },
    ],
    plugins: [
      {
        id: "graph-tables",
        name: "Graph & Tables",
        slug: "zminds/graph-tables",
        registryUrl: "https://paseo.sh/plugins/zminds/graph-tables",
        category: "visual-explanation",
        summary: "Interactive charts, tables, and diagrams in chat.",
        paseoApis: ["addCodeBlockRenderer"],
        modifiesPaseoChrome: false,
        platforms: {
          desktop: "full",
          web: "full",
          mobile: "fallback",
        },
        capabilities: {
          diagrams: "partial",
        },
      },
      {
        id: "artifacts",
        name: "Artifacts",
        slug: "run3134/artifacts",
        registryUrl: "https://paseo.sh/plugins/run3134/artifacts",
        category: "side-panel",
        summary: "Side-by-side workspace tab beside chat.",
        paseoApis: ["addWorkspacePanel"],
        modifiesPaseoChrome: false,
        platforms: {
          desktop: "full",
          web: "full",
          mobile: "fallback",
        },
        capabilities: {
          "side-by-side-visuals": "full",
        },
      },
    ],
    conflictRules: [
      {
        id: "sample-overlap",
        severity: "warning",
        pluginIds: ["graph-tables", "artifacts"],
        reason: "Sample overlap rule for schema validation tests.",
      },
    ],
    profiles: [
      {
        id: "minimal",
        name: "Minimal",
        description: "Minimal valid profile.",
        recommended: true,
        pluginIds: ["graph-tables", "artifacts"],
      },
    ],
  };
}

describe("validateCatalog", () => {
  it("accepts a well-formed minimal catalog", () => {
    const result = validateCatalog(createValidCatalog());
    assert.deepEqual(result, { valid: true, errors: [] });
  });

  it("rejects non-object inputs, wrong schemaVersion, and missing required arrays", () => {
    assert.equal(validateCatalog(null).valid, false);
    assert.equal(validateCatalog("not-an-object").valid, false);
    assert.equal(validateCatalog([]).valid, false);

    const wrongVersion = { ...createValidCatalog(), schemaVersion: 2 };
    const versionResult = validateCatalog(wrongVersion);
    assert.equal(versionResult.valid, false);
    assert.ok(versionResult.errors.some((error) => error.includes("schemaVersion")));

    const missingPlugins = { ...createValidCatalog(), plugins: "invalid" };
    const missingResult = validateCatalog(missingPlugins);
    assert.equal(missingResult.valid, false);
    assert.ok(missingResult.errors.some((error) => error.includes("plugins")));
  });

  it("rejects unsafe or malformed registry slugs", () => {
    const badSlugs = [
      "no-slash",
      "owner/repo with space",
      "owner/repo; rm -rf /",
      "-owner/repo",
      ".owner/repo",
      "owner/-repo",
      "owner/repo/extra",
      "",
    ];

    for (const slug of badSlugs) {
      const catalog = createValidCatalog();
      const firstPlugin = catalog.plugins[0];
      assert.ok(firstPlugin);
      firstPlugin.slug = slug;
      const result = validateCatalog(catalog);
      assert.equal(result.valid, false, `Expected slug "${slug}" to be rejected`);
      assert.ok(
        result.errors.some((error) => error.includes("slug")),
        `Expected slug error message for "${slug}"`,
      );
    }
  });

  it("rejects unsafe plugin, rule, and profile IDs", () => {
    const unsafePlugin = createValidCatalog();
    const firstPlugin = unsafePlugin.plugins[0];
    assert.ok(firstPlugin);
    firstPlugin.id = "bad; rm -rf /";
    const pluginRes = validateCatalog(unsafePlugin);
    assert.equal(pluginRes.valid, false);
    assert.ok(pluginRes.errors.some((error) => error.includes("id is invalid")));

    const unsafeRule = createValidCatalog();
    const firstRule = unsafeRule.conflictRules[0];
    assert.ok(firstRule);
    firstRule.id = "--flag";
    const ruleRes = validateCatalog(unsafeRule);
    assert.equal(ruleRes.valid, false);
    assert.ok(ruleRes.errors.some((error) => error.includes("id is invalid")));

    const unsafeProfile = createValidCatalog();
    const firstProfile = unsafeProfile.profiles[0];
    assert.ok(firstProfile);
    firstProfile.id = "bad id with spaces";
    const profileRes = validateCatalog(unsafeProfile);
    assert.equal(profileRes.valid, false);
    assert.ok(profileRes.errors.some((error) => error.includes("id is invalid")));
  });

  it("rejects duplicate plugin IDs, duplicate profile IDs, and duplicate slugs", () => {
    const dupPlugins = createValidCatalog();
    const firstPlugin = dupPlugins.plugins[0];
    assert.ok(firstPlugin);
    dupPlugins.plugins.push({
      ...firstPlugin,
      slug: "other/graph-tables",
    });
    const dupPluginResult = validateCatalog(dupPlugins);
    assert.equal(dupPluginResult.valid, false);
    assert.ok(dupPluginResult.errors.some((error) => error.includes("Duplicate plugin ID")));

    const dupSlugs = createValidCatalog();
    dupSlugs.plugins.push({
      ...firstPlugin,
      id: "graph-copy",
    });
    const dupSlugResult = validateCatalog(dupSlugs);
    assert.equal(dupSlugResult.valid, false);
    assert.ok(dupSlugResult.errors.some((error) => error.includes("Duplicate plugin slug")));

    const dupProfiles = createValidCatalog();
    const firstProfile = dupProfiles.profiles[0];
    assert.ok(firstProfile);
    dupProfiles.profiles.push({
      ...firstProfile,
      name: "Duplicate Minimal",
    });
    const dupProfileResult = validateCatalog(dupProfiles);
    assert.equal(dupProfileResult.valid, false);
    assert.ok(dupProfileResult.errors.some((error) => error.includes("Duplicate profile ID")));
  });

  it("rejects non-string notes and https URLs with embedded credentials or whitespace", () => {
    const badNotes = createValidCatalog();
    const firstPlugin = badNotes.plugins[0];
    assert.ok(firstPlugin);
    (firstPlugin as unknown as Record<string, unknown>).notes = 123;
    const notesResult = validateCatalog(badNotes);
    assert.equal(notesResult.valid, false);
    assert.ok(notesResult.errors.some((error) => error.includes("notes")));

    const credUrl = createValidCatalog();
    const credPlugin = credUrl.plugins[0];
    assert.ok(credPlugin);
    credPlugin.registryUrl = "https://user:pass@paseo.sh/plugins/a/b";
    const credResult = validateCatalog(credUrl);
    assert.equal(credResult.valid, false);
    assert.ok(credResult.errors.some((error) => error.includes("registryUrl")));

    const spacedUrl = createValidCatalog();
    const spacedPlugin = spacedUrl.plugins[0];
    assert.ok(spacedPlugin);
    spacedPlugin.registryUrl = " https://paseo.sh/plugins/a/b ";
    const spacedResult = validateCatalog(spacedUrl);
    assert.equal(spacedResult.valid, false);
    assert.ok(spacedResult.errors.some((error) => error.includes("registryUrl")));
  });

  it("rejects unknown plugin references in profiles and conflict rules, fewer than 2 plugins in conflict rules, and unknown capability IDs", () => {
    const badProfileRef = createValidCatalog();
    badProfileRef.profiles[0]?.pluginIds.push("does-not-exist");
    const profileRefResult = validateCatalog(badProfileRef);
    assert.equal(profileRefResult.valid, false);
    assert.ok(profileRefResult.errors.some((error) => error.includes("does-not-exist")));

    const badConflictRef = createValidCatalog();
    const firstRule = badConflictRef.conflictRules[0];
    assert.ok(firstRule);
    firstRule.pluginIds = ["graph-tables", "ghost-plugin"];
    const conflictRefResult = validateCatalog(badConflictRef);
    assert.equal(conflictRefResult.valid, false);
    assert.ok(conflictRefResult.errors.some((error) => error.includes("ghost-plugin")));

    const shortConflictRule = createValidCatalog();
    const shortRule = shortConflictRule.conflictRules[0];
    assert.ok(shortRule);
    shortRule.pluginIds = ["graph-tables"];
    const shortConflictResult = validateCatalog(shortConflictRule);
    assert.equal(shortConflictResult.valid, false);
    assert.ok(shortConflictResult.errors.some((error) => error.includes("at least 2")));

    const badCapability = createValidCatalog();
    const firstPlugin = badCapability.plugins[0];
    assert.ok(firstPlugin);
    (firstPlugin.capabilities as unknown as Record<string, string>)["nonexistent-cap"] = "full";
    const capResult = validateCatalog(badCapability);
    assert.equal(capResult.valid, false);
    assert.ok(capResult.errors.some((error) => error.includes("nonexistent-cap")));
  });

  it("rejects plugins with invalid platform support values or missing platform keys", () => {
    const invalidPlatform = createValidCatalog();
    const firstPlugin = invalidPlatform.plugins[0];
    assert.ok(firstPlugin);
    (firstPlugin.platforms as unknown as Record<string, string>).mobile = "partial";
    const invalidResult = validateCatalog(invalidPlatform);
    assert.equal(invalidResult.valid, false);
    assert.ok(invalidResult.errors.some((error) => error.includes("platforms.mobile")));

    const missingKey = createValidCatalog();
    const secondPlugin = missingKey.plugins[0];
    assert.ok(secondPlugin);
    delete (secondPlugin.platforms as Partial<typeof secondPlugin.platforms>).web;
    const missingResult = validateCatalog(missingKey);
    assert.equal(missingResult.valid, false);
    assert.ok(missingResult.errors.some((error) => error.includes("platforms.web")));
  });

  it("requires boolean modifiesPaseoChrome and forbids chrome-modifying plugins inside profiles", () => {
    const missingFlag = createValidCatalog();
    const firstPlugin = missingFlag.plugins[0];
    assert.ok(firstPlugin);
    delete (firstPlugin as unknown as Record<string, unknown>).modifiesPaseoChrome;
    const missingResult = validateCatalog(missingFlag);
    assert.equal(missingResult.valid, false);
    assert.ok(missingResult.errors.some((error) => error.includes("modifiesPaseoChrome")));

    // Allowed in catalog.plugins for auditability when NOT included in any profile
    const auditedOnly = createValidCatalog();
    auditedOnly.plugins.push({
      id: "paseo-refined",
      name: "Paseo Refined",
      slug: "moxonbox/paseo-refined",
      registryUrl: "https://paseo.sh/plugins/moxonbox/paseo-refined",
      category: "layout",
      summary: "Modifies Paseo layout chrome.",
      paseoApis: ["addWorkspacePanel"],
      modifiesPaseoChrome: true,
      platforms: { desktop: "full", web: "full", mobile: "fallback" },
      capabilities: {},
    });
    assert.deepEqual(validateCatalog(auditedOnly), { valid: true, errors: [] });

    // Rejected when included in a profile
    const includedInProfile = structuredClone(auditedOnly);
    includedInProfile.profiles[0]?.pluginIds.push("paseo-refined");
    const includedResult = validateCatalog(includedInProfile);
    assert.equal(includedResult.valid, false);
    assert.ok(includedResult.errors.some((error) => error.includes("modifiesPaseoChrome")));
  });
});
