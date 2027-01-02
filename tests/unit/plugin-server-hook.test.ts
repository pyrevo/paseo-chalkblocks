import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { handleAgentOpenBefore } from "../../plugin/server/prompt-hook.ts";
import { CHALKBLOCKS_SYSTEM_PROMPT } from "../../plugin/shared/prompt.ts";

function createOpenRequest(overrides: Record<string, unknown> = {}) {
  return {
    agentId: "agent-1",
    workspaceId: "ws-1",
    provider: "claude",
    cwd: "/tmp/repo",
    reason: "create" as const,
    purpose: "interactive" as const,
    title: "Study session",
    background: false,
    labels: {},
    metadata: {},
    capabilities: {
      tools: true,
      disabledTools: [],
      appendSystemPrompt: true,
      mcpServers: true,
    },
    appendSystemPrompt: ["Existing instruction."],
    tools: [],
    env: {},
    mcpServers: {},
    ...overrides,
  };
}

describe("handleAgentOpenBefore", () => {
  it("appends CHALKBLOCKS_SYSTEM_PROMPT for interactive sessions that support it", async () => {
    const request = createOpenRequest();
    const result = await handleAgentOpenBefore({ request });
    assert.ok(result);
    assert.deepEqual(result.appendSystemPrompt, [
      "Existing instruction.",
      CHALKBLOCKS_SYSTEM_PROMPT,
    ]);
  });

  it("skips background agents, history opens, and sessions without appendSystemPrompt capability", async () => {
    assert.equal(
      await handleAgentOpenBefore({ request: createOpenRequest({ background: true }) }),
      undefined,
    );
    assert.equal(
      await handleAgentOpenBefore({ request: createOpenRequest({ purpose: "history" }) }),
      undefined,
    );
    assert.equal(
      await handleAgentOpenBefore({
        request: createOpenRequest({
          capabilities: {
            tools: true,
            disabledTools: [],
            appendSystemPrompt: false,
            mcpServers: true,
          },
        }),
      }),
      undefined,
    );
  });

  it("does not duplicate CHALKBLOCKS_SYSTEM_PROMPT when already present", async () => {
    const request = createOpenRequest({
      appendSystemPrompt: [CHALKBLOCKS_SYSTEM_PROMPT],
    });
    const result = await handleAgentOpenBefore({ request });
    assert.equal(result, undefined);
  });

  it("teaches only chalk-* tags for all 6 blocks plus curves, thresholds, and anti-noise guidance", () => {
    for (const token of [
      "Paseo Chalkblocks",
      "chalk-flow",
      "chalk-chart",
      "chalk-table",
      "chalk-trace",
      "chalk-explain",
      "chalk-interactive",
      "plot",
      "curves",
      "thresholds",
      "series",
      "deltaTone",
      "histogram",
      "heatmap",
      "matrix",
      "referenceLines",
      "max 6",
      "max 12 labeled",
      "volcano",
      "1.301",
      "error",
      "ciLow",
      "ciHigh",
      "band: false",
      "1-2 visual blocks",
      'default to "horizontal"',
      "provide `y` or `value`",
      "bare param names",
      "NEVER `{{...}}`",
      "xVar must differ",
      "Prefer",
      "NEVER use ```json",
    ]) {
      assert.ok(
        CHALKBLOCKS_SYSTEM_PROMPT.includes(token),
        `Expected CHALKBLOCKS_SYSTEM_PROMPT to include "${token}"`,
      );
    }
    assert.equal(
      /openghost|\bog-[a-z-]+/i.test(CHALKBLOCKS_SYSTEM_PROMPT),
      false,
      "CHALKBLOCKS_SYSTEM_PROMPT must teach only chalk-* tags, never legacy aliases or old name",
    );
  });
});
