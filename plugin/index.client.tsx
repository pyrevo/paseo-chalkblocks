import type { PluginClientContext } from "@getpaseo/plugin/client";
import { ChartBlock } from "./client/components/ChartBlock.tsx";
import { ExplainBlock } from "./client/components/ExplainBlock.tsx";
import { FlowBlock } from "./client/components/FlowBlock.tsx";
import { TableBlock } from "./client/components/TableBlock.tsx";
import { TraceBlock } from "./client/components/TraceBlock.tsx";
import { CHART_LANGUAGES } from "./shared/chart.ts";
import { EXPLAIN_LANGUAGES } from "./shared/explain.ts";
import { FLOW_LANGUAGES } from "./shared/flow.ts";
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

  return () => {
    removeFlow();
    removeChart();
    removeTable();
    removeTrace();
    removeExplain();
  };
}
