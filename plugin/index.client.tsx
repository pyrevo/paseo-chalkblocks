import type { PluginClientContext } from "@getpaseo/plugin/client";
import { ChartBlock } from "./client/components/ChartBlock.tsx";
import { ExplainBlock } from "./client/components/ExplainBlock.tsx";
import { FlowBlock } from "./client/components/FlowBlock.tsx";
import { InteractiveBlock } from "./client/components/InteractiveBlock.tsx";
import { TableBlock } from "./client/components/TableBlock.tsx";
import { TraceBlock } from "./client/components/TraceBlock.tsx";
import { detectOpenGhostJson } from "./client/lib/json-autodetect.ts";
import { CHART_LANGUAGES } from "./shared/chart.ts";
import { EXPLAIN_LANGUAGES } from "./shared/explain.ts";
import { FLOW_LANGUAGES } from "./shared/flow.ts";
import { INTERACTIVE_LANGUAGES } from "./shared/interactive.ts";
import { TABLE_LANGUAGES } from "./shared/table.ts";
import { TRACE_LANGUAGES } from "./shared/trace.ts";

export default function contribute(client: PluginClientContext) {
  const removeFlow = client.addCodeBlockRenderer({
    id: "openghost-flow",
    languages: FLOW_LANGUAGES,
    render: (input) => <FlowBlock input={input} />,
  });

  const removeChart = client.addCodeBlockRenderer({
    id: "openghost-chart",
    languages: CHART_LANGUAGES,
    render: (input) => <ChartBlock input={input} />,
  });

  const removeTable = client.addCodeBlockRenderer({
    id: "openghost-table",
    languages: TABLE_LANGUAGES,
    render: (input) => <TableBlock input={input} />,
  });

  const removeTrace = client.addCodeBlockRenderer({
    id: "openghost-trace",
    languages: TRACE_LANGUAGES,
    render: (input) => <TraceBlock input={input} />,
  });

  const removeExplain = client.addCodeBlockRenderer({
    id: "openghost-explain",
    languages: EXPLAIN_LANGUAGES,
    render: (input) => <ExplainBlock input={input} />,
  });

  const removeInteractive = client.addCodeBlockRenderer({
    id: "openghost-interactive",
    languages: INTERACTIVE_LANGUAGES,
    render: (input) => <InteractiveBlock input={input} />,
  });

  // Fallback for LLMs (e.g. DeepSeek) that emit a valid OpenGhost payload inside ```json.
  const removeJsonFallback = client.addCodeBlockRenderer({
    id: "openghost-json-fallback",
    languages: ["json"],
    render: (input) => {
      if (!input.closed) return null;
      const kind = detectOpenGhostJson(input.code);
      if (!kind) return null;
      switch (kind) {
        case "flow":
          return <FlowBlock input={input} />;
        case "chart":
          return <ChartBlock input={input} />;
        case "table":
          return <TableBlock input={input} />;
        case "trace":
          return <TraceBlock input={input} />;
        case "explain":
          return <ExplainBlock input={input} />;
        case "interactive":
          return <InteractiveBlock input={input} />;
      }
    },
  });

  return () => {
    removeFlow();
    removeChart();
    removeTable();
    removeTrace();
    removeExplain();
    removeInteractive();
    removeJsonFallback();
  };
}
