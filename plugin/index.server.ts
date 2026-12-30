import type { PluginServerContext } from "@getpaseo/plugin/server";
import { handleAgentOpenBefore } from "./server/prompt-hook.ts";

export default function contribute(server: PluginServerContext) {
  const removeHook = server.addHook("agent.open.before", handleAgentOpenBefore);
  return () => {
    removeHook();
  };
}
