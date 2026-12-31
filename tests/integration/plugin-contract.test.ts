import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, it } from "node:test";
import {
  computeInteractivePlot,
  computeInteractiveState,
  getDefaultParamValues,
  parseInteractiveBlock,
} from "../../plugin/client/lib/interactive-engine.ts";
import contributeServer from "../../plugin/index.server.ts";
import { OPENGHOST_SYSTEM_PROMPT } from "../../plugin/shared/prompt.ts";

const ROOT_DIR = resolve(import.meta.dirname, "../..");
const PLUGIN_DIR = resolve(ROOT_DIR, "plugin");

function collectFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules") continue;
    const fullPath = join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      results.push(...collectFiles(fullPath));
    } else {
      results.push(fullPath);
    }
  }
  return results;
}

describe("paseo-openghost plugin manifest and overview compliance", () => {
  it("has valid paseo-plugin.json targeting Paseo >=0.23.2", () => {
    const manifest = JSON.parse(
      readFileSync(resolve(PLUGIN_DIR, "paseo-plugin.json"), "utf8"),
    ) as {
      id: string;
      name: string;
      description: string;
      requirements: { paseo: string };
    };
    assert.equal(manifest.id, "paseo-openghost");
    assert.equal(manifest.requirements.paseo, ">=0.23.2");
    assert.ok(manifest.name.length > 0);
    assert.ok(manifest.description.length > 0);
  });

  it("keeps OVERVIEW.md free of forbidden installation commands", () => {
    const overview = readFileSync(resolve(PLUGIN_DIR, "OVERVIEW.md"), "utf8");
    assert.equal(/paseo plugin add|npm install|\bnpm i\b/i.test(overview), false);
  });
});

describe("paseo runtime boundary and cross-platform audit", () => {
  it("contains no extra code modules in plugin root", () => {
    const rootCodeFiles = readdirSync(PLUGIN_DIR).filter(
      (name) => /\.(ts|tsx|js|jsx)$/.test(name),
    );
    assert.deepEqual(rootCodeFiles.sort(), ["index.client.tsx", "index.server.ts"]);
  });

  it("contains no DOM globals, HTML elements, banned libs, server imports, or node imports in client code", () => {
    const clientFiles = [
      resolve(PLUGIN_DIR, "index.client.tsx"),
      ...collectFiles(resolve(PLUGIN_DIR, "client")),
    ];
    const domAudit =
      /\b(document\.|window\.|globalThis\.document|self\.|localStorage|navigator\.|XMLHttpRequest|WebSocket|fetch\()|<(div|span|p|a|button|input|textarea|select|option|form|label|img|svg|path|canvas|video|audio|ul|ol|li|h[1-6]|table|thead|tbody|tr|td|th|section|article|header|footer|main|nav|aside|pre|code|strong|em|br|hr)[ />]|<\/[a-z]+>|className=|onClick=/;
    const boundaryAudit =
      /from\s+["'](?:\.\.?\/)*server\/|from\s+["'](?:node:|react-dom|lucide-react-native|react-native-svg|@getpaseo\/plugin\/client\/host)|\brequire\s*\(|\bimport\s*\(/;

    for (const file of clientFiles) {
      const content = readFileSync(file, "utf8");
      assert.equal(
        domAudit.test(content),
        false,
        `DOM/HTML/network usage detected in client file: ${file}`,
      );
      assert.equal(
        boundaryAudit.test(content),
        false,
        `Forbidden import detected in client file: ${file}`,
      );
    }
  });

  it("contains no client, React, filesystem, network, or shell access in server code", () => {
    const serverFiles = [
      resolve(PLUGIN_DIR, "index.server.ts"),
      ...collectFiles(resolve(PLUGIN_DIR, "server")),
    ];
    const forbidden =
      /from\s+["'](?:\.\.?\/)*client\/|from\s+["'](?:react(?:-native)?|@getpaseo\/plugin\/client|node:|fs|child_process|net|http|https)["']|\b(fetch|XMLHttpRequest|WebSocket|exec|spawn)\s*\(/;

    for (const file of serverFiles) {
      const content = readFileSync(file, "utf8");
      assert.equal(
        forbidden.test(content),
        false,
        `Forbidden import or side-effect API detected in server file: ${file}`,
      );
    }
  });

  it("keeps shared modules free of React, client, server, and node imports", () => {
    const sharedFiles = collectFiles(resolve(PLUGIN_DIR, "shared"));
    const forbidden =
      /from\s+["'](?:\.\.?\/)*(?:client|server)\/|from\s+["'](?:react(?:-native)?|node:)/;

    for (const file of sharedFiles) {
      const content = readFileSync(file, "utf8");
      assert.equal(
        forbidden.test(content),
        false,
        `Forbidden cross-runtime import detected in shared file: ${file}`,
      );
    }
  });

  it("routes all component accent colors through theme-colors.ts instead of raw theme.colors.accent", () => {
    const componentFiles = collectFiles(resolve(PLUGIN_DIR, "client/components"));
    for (const file of componentFiles) {
      const content = readFileSync(file, "utf8");
      assert.equal(
        /theme\.colors\.accent(?:Foreground)?\b/.test(content),
        false,
        `Direct theme.colors.accent usage detected in ${file}; use resolveVisualAccent/resolveSeriesColor instead`,
      );
    }
  });
});

describe("server contribution contract", () => {
  it("registers agent.open.before hook, cleans it up, and appends prompt only for interactive opens", async () => {
    let removed = false;
    let registeredName = "";
    let registeredHandler:
      | ((payload: { request: Record<string, unknown> }) => Promise<Record<string, unknown> | undefined>)
      | undefined;

    const mockServer = {
      addHook(name: string, handler: typeof registeredHandler) {
        registeredName = name;
        registeredHandler = handler;
        return () => {
          removed = true;
        };
      },
    };

    const cleanup = contributeServer(mockServer as never);
    assert.equal(registeredName, "agent.open.before");
    assert.ok(registeredHandler);

    const interactiveResult = await registeredHandler({
      request: {
        background: false,
        purpose: "interactive",
        capabilities: { appendSystemPrompt: true },
        appendSystemPrompt: [],
      },
    });
    assert.ok(interactiveResult);
    assert.deepEqual(interactiveResult.appendSystemPrompt, [OPENGHOST_SYSTEM_PROMPT]);

    const historyResult = await registeredHandler({
      request: {
        background: false,
        purpose: "history",
        capabilities: { appendSystemPrompt: true },
        appendSystemPrompt: [],
      },
    });
    assert.equal(historyResult, undefined);

    const backgroundResult = await registeredHandler({
      request: {
        background: true,
        purpose: "interactive",
        capabilities: { appendSystemPrompt: true },
        appendSystemPrompt: [],
      },
    });
    assert.equal(backgroundResult, undefined);

    await cleanup();
    assert.equal(removed, true);
  });
});

describe("plugin TypeScript typecheck and CI workflow", () => {
  it("registers all 6 OpenGhost block renderers in index.client.tsx", () => {
    const clientEntry = readFileSync(resolve(PLUGIN_DIR, "index.client.tsx"), "utf8");
    for (const id of [
      "openghost-flow",
      "openghost-chart",
      "openghost-table",
      "openghost-trace",
      "openghost-explain",
      "openghost-interactive",
      "openghost-json-fallback",
    ]) {
      assert.ok(
        clientEntry.includes(`id: "${id}"`),
        `Expected index.client.tsx to register renderer "${id}"`,
      );
    }
  });

  it("includes a GitHub Actions CI workflow running typecheck, tests, and catalog validation", () => {
    const ciWorkflow = readFileSync(resolve(ROOT_DIR, ".github/workflows/ci.yml"), "utf8");
    assert.ok(ciWorkflow.includes("npm --prefix plugin ci"));
    assert.ok(ciWorkflow.includes("npm run typecheck:plugin"));
    assert.ok(ciWorkflow.includes("npm test"));
    assert.ok(ciWorkflow.includes("npm run validate"));
  });

  it("includes an upstream @getpaseo/plugin compatibility workflow without mutating lockfiles", () => {
    const compatWorkflow = readFileSync(
      resolve(ROOT_DIR, ".github/workflows/paseo-compat.yml"),
      "utf8",
    );
    assert.ok(compatWorkflow.includes("schedule:"));
    assert.ok(compatWorkflow.includes("workflow_dispatch:"));
    assert.ok(compatWorkflow.includes("contents: read"));
    assert.ok(compatWorkflow.includes("issues: write"));
    assert.ok(compatWorkflow.includes("npm view @getpaseo/plugin version"));
    assert.ok(compatWorkflow.includes("--no-save --no-package-lock"));
    assert.ok(compatWorkflow.includes("github.paginate"));
    assert.ok(compatWorkflow.includes("repeat(longest + 1)"));
    assert.ok(compatWorkflow.includes("npm run typecheck:plugin"));
    assert.ok(compatWorkflow.includes("npm test"));
  });

  it("passes tsc --noEmit against installed @getpaseo/plugin", () => {
    execFileSync("npm", ["--prefix", "plugin", "run", "typecheck"], {
      cwd: ROOT_DIR,
      encoding: "utf8",
      stdio: "pipe",
    });
  });
});

describe("paseo-openghost publishing readiness", () => {
  it("has publishable plugin/package.json metadata synced with root package.json and plugin/package-lock.json", () => {
    const rootPkg = JSON.parse(readFileSync(resolve(ROOT_DIR, "package.json"), "utf8")) as {
      version: string;
    };
    const pkg = JSON.parse(readFileSync(resolve(PLUGIN_DIR, "package.json"), "utf8")) as {
      name: string;
      private?: boolean;
      version: string;
      license?: string;
      description?: string;
      author?: string;
      repository?: { type?: string; url?: string; directory?: string };
      publishConfig?: { access?: string };
      keywords?: string[];
      files?: string[];
    };
    const lock = JSON.parse(readFileSync(resolve(PLUGIN_DIR, "package-lock.json"), "utf8")) as {
      name: string;
      version: string;
      packages: Record<string, { version?: string; license?: string }>;
    };

    assert.notEqual(pkg.private, true);
    assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
    assert.equal(rootPkg.version, pkg.version);
    assert.equal(pkg.license, "MIT");
    assert.ok(pkg.description && pkg.description.length > 0);
    assert.ok(pkg.author && pkg.author.length > 0);
    assert.equal(pkg.repository?.directory, "plugin");
    assert.equal(pkg.publishConfig?.access, "public");
    assert.ok(Array.isArray(pkg.keywords) && pkg.keywords.length >= 3);

    const files = pkg.files ?? [];
    for (const required of [
      "paseo-plugin.json",
      "OVERVIEW.md",
      "LICENSE",
      "assets/",
      "index.client.tsx",
      "index.server.ts",
      "client/",
      "server/",
      "shared/",
    ]) {
      assert.ok(files.includes(required), `Expected plugin/package.json files to include "${required}"`);
    }

    assert.equal(lock.name, pkg.name);
    assert.equal(lock.version, pkg.version);
    assert.equal(lock.packages[""]?.version, pkg.version);
    assert.equal(lock.packages[""]?.license, pkg.license);
  });

  it("keeps docs/PUBLISHING.md aligned with the current plugin package version", () => {
    const pkg = JSON.parse(readFileSync(resolve(PLUGIN_DIR, "package.json"), "utf8")) as {
      version: string;
    };
    const publishing = readFileSync(resolve(ROOT_DIR, "docs/PUBLISHING.md"), "utf8");
    const tag = `v${pkg.version}`;
    for (const expected of [
      `# Publishing \`paseo-openghost\` (\`${tag}\`)`,
      `paseo plugin install github:pyrevo/paseo-openghost:plugin --ref ${tag}`,
      `version: "${pkg.version}"`,
      `git tag -a ${tag}`,
      `git push origin ${tag}`,
      `https://github.com/pyrevo/paseo-openghost/tree/${tag}/plugin`,
    ]) {
      assert.ok(
        publishing.includes(expected),
        `Expected docs/PUBLISHING.md to contain "${expected}"`,
      );
    }
    for (const stale of [
      /--ref v0\.1\.0\b/,
      /tree\/v0\.1\.0\/plugin/,
      /version:\s*"0\.1\.0"/,
      /git tag(?:\s+-a)?\s+v0\.1\.0\b/,
    ]) {
      assert.equal(
        stale.test(publishing),
        false,
        `Expected docs/PUBLISHING.md not to contain stale v0.1.0 instruction matching ${String(stale)}`,
      );
    }
  });

  it("includes plugin/LICENSE matching root LICENSE verbatim", () => {
    const rootLicense = readFileSync(resolve(ROOT_DIR, "LICENSE"), "utf8");
    const pluginLicense = readFileSync(resolve(PLUGIN_DIR, "LICENSE"), "utf8");
    assert.equal(pluginLicense, rootLicense);
  });

  it("keeps required Paseo listing sections in order inside plugin/OVERVIEW.md", () => {
    const overview = readFileSync(resolve(PLUGIN_DIR, "OVERVIEW.md"), "utf8");
    const headings = [
      "## What it does",
      "## How it works",
      "## Setup",
      "## Capabilities, data, and limits",
    ];
    let prevIndex = -1;
    for (const heading of headings) {
      const idx = overview.indexOf(heading);
      assert.ok(idx > prevIndex, `Expected "${heading}" after previous section in OVERVIEW.md`);
      prevIndex = idx;
    }
  });

  it("lists existing whitespace-free English media assets in plugin/paseo-plugin.json", () => {
    const manifest = JSON.parse(readFileSync(resolve(PLUGIN_DIR, "paseo-plugin.json"), "utf8")) as {
      media?: string[];
    };
    const media = manifest.media ?? [];
    assert.ok(media.length >= 1, "Expected at least one media entry in manifest.media");
    assert.match(
      media[0] ?? "",
      /\.(png|jpe?g|webp|gif)$/i,
      "Expected first media entry to be an image (store card thumbnail)",
    );
    for (const item of media) {
      assert.equal(item.startsWith("/"), false, `Expected relative media path, got "${item}"`);
      assert.equal(/\s/.test(item), false, `Expected whitespace-free media path, got "${item}"`);
      assert.match(
        item,
        /\.(png|jpe?g|webp|gif|mp4|webm)$/i,
        `Expected Paseo-supported media extension, got "${item}"`,
      );
      assert.ok(
        existsSync(resolve(PLUGIN_DIR, item)),
        `Expected media asset to exist on disk: ${item}`,
      );
    }
  });

  it("packs cleanly via npm pack --dry-run from plugin/ without node_modules or tsconfig.json", () => {
    const pkg = JSON.parse(readFileSync(resolve(PLUGIN_DIR, "package.json"), "utf8")) as {
      version: string;
    };
    const manifest = JSON.parse(readFileSync(resolve(PLUGIN_DIR, "paseo-plugin.json"), "utf8")) as {
      media?: string[];
    };
    const cacheDir = mkdtempSync(join(tmpdir(), "paseo-openghost-npm-cache-"));
    let stdout = "";
    try {
      stdout = execFileSync(
        "npm",
        ["pack", "--dry-run", "--json", "--cache", cacheDir],
        {
          cwd: PLUGIN_DIR,
          encoding: "utf8",
          stdio: "pipe",
        },
      );
    } finally {
      rmSync(cacheDir, { recursive: true, force: true });
    }
    const parsed = JSON.parse(stdout) as
      | Array<{ version?: string; files?: Array<{ path: string }> }>
      | Record<string, { version?: string; files?: Array<{ path: string }> }>;
    const entry = Array.isArray(parsed) ? parsed[0] : Object.values(parsed)[0];

    assert.ok(entry, "Expected npm pack --dry-run JSON entry");
    assert.equal(entry.version, pkg.version);

    const paths = new Set((entry.files ?? []).map((f) => f.path));
    for (const required of [
      "paseo-plugin.json",
      "OVERVIEW.md",
      "LICENSE",
      "index.client.tsx",
      "index.server.ts",
      "client/lib/math-format.ts",
      "client/components/ExplainBlock.tsx",
      "server/prompt-hook.ts",
      "shared/interactive.ts",
      "shared/prompt.ts",
      "client/lib/expr-eval.ts",
      "client/lib/interactive-engine.ts",
      "client/lib/theme-colors.ts",
      "client/components/InteractiveBlock.tsx",
      ...(manifest.media ?? []),
    ]) {
      assert.ok(paths.has(required), `Expected tarball to contain "${required}"`);
    }
    assert.equal(
      [...paths].some((p) => p.endsWith(".DS_Store")),
      false,
      "Tarball must not include .DS_Store",
    );
    assert.equal(
      [...paths].some((p) => p.endsWith(".zip")),
      false,
      "Tarball must not include .zip archives",
    );
    assert.equal(
      [...paths].some((p) => p.startsWith("node_modules/")),
      false,
      "Tarball must not include node_modules/",
    );
    assert.equal(paths.has("tsconfig.json"), false, "Tarball must not include tsconfig.json");
    assert.equal(paths.has("package-lock.json"), false, "Tarball must not include package-lock.json");
    assert.equal(paths.has(".gitignore"), false, "Tarball must not include .gitignore");
  });
});

describe("README.md showcase and accuracy contract", () => {
  const readmePath = resolve(ROOT_DIR, "README.md");

  function readReadme(): string {
    return readFileSync(readmePath, "utf8");
  }

  function extractSection(markdown: string, headingPrefix: string): string {
    const escaped = headingPrefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = new RegExp(`^${escaped}[ \\t]*$`, "m").exec(markdown);
    assert.ok(match && match.index !== undefined, `Expected README.md to contain section "${headingPrefix}"`);
    const start = match.index;
    const afterHeading = start + match[0].length;
    const rest = markdown.slice(afterHeading);
    const nextHeading = rest.search(/\n##\s+/);
    return nextHeading >= 0 ? markdown.slice(start, afterHeading + nextHeading) : markdown.slice(start);
  }

  it("removes first-party claims while keeping zero third-party runtime dependency wording", () => {
    const readme = readReadme();
    assert.equal(
      /first[\s\-\u2010-\u2015]+party/i.test(readme),
      false,
      "README.md must not claim to be a first-party Paseo plugin",
    );
    assert.match(
      readme,
      /zero third-party runtime|no third-party runtime/i,
      "README.md must still state the zero third-party runtime plugin dependency posture",
    );
  });

  it("embeds hero image near the top and links the 15s promo video", () => {
    const readme = readReadme().replace(/<!--[\s\S]*?-->/g, "");
    const firstSectionMatch = /^##\s+/m.exec(readme);
    const heroArea = firstSectionMatch ? readme.slice(0, firstSectionMatch.index) : readme;

    assert.ok(
      heroArea.includes("![Paseo OpenGhost](plugin/assets/slide-hero.png)"),
      "Expected README.md hero area to embed plugin/assets/slide-hero.png before the first ## heading",
    );
    assert.match(
      heroArea,
      /\[[^\]]+\]\(plugin\/assets\/paseo-openghost-promo-15s\.mp4\)/,
      "Expected README.md hero area to link plugin/assets/paseo-openghost-promo-15s.mp4 via Markdown link",
    );
    assert.match(
      heroArea,
      /\[[^\]]+\]\(https:\/\/paseo\.sh\/plugins\/pyrevo\/paseo-openghost\)/,
      "Expected README.md hero area to link the live Paseo registry listing",
    );
    assert.ok(existsSync(resolve(ROOT_DIR, "plugin/assets/slide-hero.png")));
    assert.ok(existsSync(resolve(ROOT_DIR, "plugin/assets/paseo-openghost-promo-15s.mp4")));
  });

  it("leads Install with registry add, cites approved PR #8395, and removes pending-review wording", () => {
    const readme = readReadme();
    const publishing = readFileSync(resolve(ROOT_DIR, "docs/PUBLISHING.md"), "utf8");
    const pkg = JSON.parse(readFileSync(resolve(PLUGIN_DIR, "package.json"), "utf8")) as {
      version: string;
    };
    const tag = `v${pkg.version}`;
    const installSection = extractSection(readme, "## Install");
    assert.match(installSection, />=\s*0\.23\.2/, "Install section must state Paseo >= 0.23.2");
    assert.match(installSection, /\bdaemon\b/i, "Install section must mention daemon requirement");
    assert.match(installSection, /\bapp\b/i, "Install section must mention app requirement");

    const registryCmd = "paseo plugin add pyrevo/paseo-openghost";
    const githubTagCmd = `paseo plugin install github:pyrevo/paseo-openghost:plugin --ref ${tag}`;
    const githubMainCmd = "paseo plugin install github:pyrevo/paseo-openghost:plugin --ref main";
    const localCmd = 'paseo plugin install "$(pwd)/plugin"';
    const registryIdx = installSection.indexOf(registryCmd);
    const githubTagIdx = installSection.indexOf(githubTagCmd);
    const githubMainIdx = installSection.indexOf(githubMainCmd);
    const localIdx = installSection.indexOf(localCmd);
    assert.ok(registryIdx >= 0, `Install section must lead with "${registryCmd}"`);
    assert.ok(githubTagIdx >= 0, `Install section must keep pinned "${githubTagCmd}" as an alternative`);
    assert.ok(githubMainIdx >= 0, `Install section must keep "${githubMainCmd}" as an alternative`);
    assert.ok(localIdx >= 0, `Install section must keep "${localCmd}" as an alternative`);
    assert.ok(
      registryIdx < githubTagIdx && githubTagIdx < githubMainIdx && githubMainIdx < localIdx,
      "Install commands must be ordered: registry add -> pinned tag -> main -> local checkout",
    );
    assert.match(installSection, /getpaseo\/plugins#8395/, "Install section must reference merged PR getpaseo/plugins#8395");
    assert.match(installSection, /approved/i, "Install section must note approved registry status");
    assert.match(
      installSection,
      /https:\/\/paseo\.sh\/plugins\/pyrevo\/paseo-openghost/,
      "Install section must link the live Paseo registry listing",
    );
    assert.equal(
      /--ref v0\.1\.0\b/.test(installSection),
      false,
      "Install section must not recommend stale --ref v0.1.0",
    );
    const staleReviewRe = /currently reviewing|is still reviewing|\bunder review\b|\bpending review\b|\bawaiting review\b|\bin review\b|currently reviewing `v0\.1\.0`/i;
    assert.equal(staleReviewRe.test(readme), false, "README.md must not claim registry submission is still in review");
    assert.equal(staleReviewRe.test(publishing), false, "docs/PUBLISHING.md must not claim registry submission is still in review");
  });

  it("lists all 6 renderers and aliases in Visual Renderers without stale five-renderer wording", () => {
    const readme = readReadme();
    const renderersSection = extractSection(readme, "## Visual Renderers");
    for (const [id, alias] of [
      ["openghost-flow", "og-flow"],
      ["openghost-chart", "og-chart"],
      ["openghost-table", "og-table"],
      ["openghost-trace", "og-trace"],
      ["openghost-explain", "og-explain"],
      ["openghost-interactive", "og-sim"],
    ] as const) {
      assert.ok(renderersSection.includes(`\`${id}\``), `Expected ## Visual Renderers to list "${id}"`);
      assert.ok(renderersSection.includes(`\`${alias}\``), `Expected ## Visual Renderers to list alias "${alias}"`);
    }
    assert.equal(
      /(?:five|5)[- ]renderers?\b|five fenced/i.test(readme),
      false,
      "README.md must not contain stale five-renderer wording",
    );
  });

  it("includes a copy-pasteable schema-valid openghost-interactive example with finite bars, outputs, and clean formulas", () => {
    const tryItSection = extractSection(readReadme(), "## Try It");
    const fenceRe = /^ {0,3}```(openghost-interactive)[ \t]*\n([\s\S]*?)^ {0,3}```[ \t]*$/gm;
    const matches = [...tryItSection.matchAll(fenceRe)];
    assert.ok(matches.length >= 1, "Expected at least one openghost-interactive fenced block inside ## Try It");

    for (const match of matches) {
      const body = match[2] ?? "";
      const parsed = parseInteractiveBlock(body);
      assert.equal(
        parsed.ok,
        true,
        `Expected README openghost-interactive example to parse cleanly: ${parsed.ok ? "" : parsed.error}`,
      );
      const defaults = getDefaultParamValues(parsed.value);
      const statesToCheck = [
        { label: "default", values: defaults, state: computeInteractiveState(parsed.value, defaults) },
        ...(parsed.value.presets ?? []).map((preset) => {
          const values = { ...defaults, ...preset.values };
          return {
            label: `preset "${preset.label}"`,
            values,
            state: computeInteractiveState(parsed.value, values),
          };
        }),
      ];
      for (const { label, values, state } of statesToCheck) {
        for (const bar of state.bars) {
          assert.ok(
            bar.value !== null && Number.isFinite(bar.value),
            `Expected finite bar value for ${label} / "${bar.label}", got ${String(bar.value)}`,
          );
        }
        assert.ok(state.outputs.length >= 1);
        for (const out of state.outputs) {
          assert.ok(
            out.value !== null && Number.isFinite(out.value),
            `Expected finite output for ${label} / "${out.label}", got ${String(out.value)}`,
          );
          if (out.formattedFormula !== undefined) {
            assert.equal(
              /\{\{|\}\}|\\frac/.test(out.formattedFormula),
              false,
              `Expected clean formatted formula for ${label} / "${out.label}", got "${out.formattedFormula}"`,
            );
          }
        }
        if (parsed.value.plot) {
          const plotLayout = computeInteractivePlot(parsed.value, values, 420, 200);
          assert.equal(plotLayout.hasFinitePoints, true, `Expected finite plot points for ${label}`);
          assert.ok(
            plotLayout.curves.some((c) => c.segments.length >= 1),
            `Expected rendered plot segments for ${label}`,
          );
          if (parsed.value.plot.markerX !== undefined) {
            assert.ok(plotLayout.marker, `Expected plot marker for ${label}`);
          }
        }
      }
      if (parsed.value.outputs.some((o) => (o.thresholds?.length ?? 0) > 0)) {
        const defaultState = computeInteractiveState(parsed.value, defaults);
        assert.ok(
          defaultState.outputs.some((o) => o.threshold !== undefined),
          "Expected default README interactive example to match a threshold badge",
        );
      }
    }
  });

  it("collapses Cycle 1 evaluation harness profiles inside a GitHub-safe <details> block", () => {
    const readme = readReadme();
    const detailsBlocks = [...readme.matchAll(/<details>\s*([\s\S]*?)<\/details>/g)];
    assert.ok(detailsBlocks.length >= 1, "Expected at least one <details>...</details> block in README.md");

    const mainBody = readme.replace(/<details>[\s\S]*?<\/details>/g, "");
    const matchingBlock = detailsBlocks.find((m) => (m[1] ?? "").includes("recommended-ds-chat"));
    assert.ok(matchingBlock, "Expected a <details> block containing the Cycle 1 profiles");

    const rawDetails = matchingBlock[0];
    assert.match(
      rawDetails,
      /<summary>[^<]+<\/summary>\n\n/,
      "Expected a blank line after </summary> so GitHub renders Markdown inside <details>",
    );
    assert.match(
      rawDetails,
      /\n\n<\/details>$/,
      "Expected a blank line before </details> so GitHub closes Markdown blocks cleanly",
    );

    for (const profileId of ["recommended-ds-chat", "inline-genui-chat", "minimal-inline-chat"]) {
      assert.equal(
        mainBody.includes(profileId),
        false,
        `Expected Cycle 1 profile "${profileId}" to live inside <details>, not main README body`,
      );
      assert.ok(
        rawDetails.includes(profileId),
        `Expected Cycle 1 profile "${profileId}" to remain discoverable inside <details>`,
      );
    }
  });

  it("resolves all relative Markdown links and image paths on disk", () => {
    const readme = readReadme();
    const withoutFences = readme.replace(/^ {0,3}```[^\n]*\n[\s\S]*?^ {0,3}```[ \t]*$/gm, "");
    const withoutInlineCode = withoutFences.replace(/`[^`\n]+`/g, "");
    const linkRe = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

    const checked: string[] = [];
    for (const match of withoutInlineCode.matchAll(linkRe)) {
      const rawTarget = match[1] ?? "";
      if (/^(?:https?:|mailto:|#)/i.test(rawTarget)) continue;
      const targetPath = rawTarget.split("#")[0]?.split("?")[0] ?? "";
      if (!targetPath) continue;
      checked.push(targetPath);
      assert.ok(
        existsSync(resolve(ROOT_DIR, targetPath)),
        `Broken relative link in README.md: "${rawTarget}"`,
      );
    }
    assert.ok(checked.length >= 10, `Expected README.md link checker to verify >=10 local links, got ${checked.length}`);
  });
});
