import type { PluginHookPayload, PluginHookResult } from "@getpaseo/plugin/server";
import { CHALKBLOCKS_SYSTEM_PROMPT } from "../shared/prompt.ts";

export async function handleAgentOpenBefore({
  request,
}: PluginHookPayload<"agent.open.before">): Promise<PluginHookResult<"agent.open.before">> {
  if (request.background || request.purpose !== "interactive") {
    return undefined;
  }

  if (!request.capabilities.appendSystemPrompt) {
    console.log(
      `[paseo-chalkblocks] Provider "${request.provider}" does not support appendSystemPrompt; skipping visual block instructions.`,
    );
    return undefined;
  }

  const existing = request.appendSystemPrompt ?? [];
  if (existing.includes(CHALKBLOCKS_SYSTEM_PROMPT)) {
    return undefined;
  }

  return {
    ...request,
    appendSystemPrompt: [...existing, CHALKBLOCKS_SYSTEM_PROMPT],
  };
}
