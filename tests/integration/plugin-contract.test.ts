import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, it } from "node:test";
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

describe("paseo-openghost publishing readiness (v0.1.0)", () => {
  it("has publishable plugin/package.json metadata synced with plugin/package-lock.json", () => {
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
