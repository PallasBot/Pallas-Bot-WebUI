import StateBlock from "@/components/StateBlock";
import useAiStatisticsModel from "./useAiStatisticsModel";
import AiOverviewContent from "./AiOverviewContent";
import AiTokenContent from "./AiTokenContent";
import AiCostContent from "./AiCostContent";
import AiRetrievalContent from "./AiRetrievalContent";
import AiCallsContent from "./AiCallsContent";

export default function AiStatisticsPage({ view }: { view: "overview" | "usage" }) {
  const model = useAiStatisticsModel({ view });
  const { loading, taskStatsQ, hasRangeRecords } = model;
  const content = (
      <StateBlock loading={loading} error={taskStatsQ.data ? undefined : taskStatsQ.error}>
        {taskStatsQ.isRefetchError ? <p role="alert" className="text-sm text-destructive">刷新失败，当前显示上次成功的数据</p> : taskStatsQ.isFetching && !loading ? <p role="status" className="text-xs text-muted-foreground">正在刷新用量数据…</p> : null}
        {!loading && !hasRangeRecords ? <p role="status" className="text-sm text-muted-foreground">所选日期没有统计记录；固定周期仍按各自日期计算</p> : null}
        {model.activeTab === "overview" ? <AiOverviewContent {...model} /> : null}
        {model.activeTab === "token" ? <AiTokenContent {...model} /> : null}
        {model.activeTab === "cost" ? <AiCostContent {...model} /> : null}
        {model.activeTab === "rag" ? <AiRetrievalContent {...model} /> : null}
        {model.activeTab === "calls" ? <AiCallsContent {...model} /> : null}
      </StateBlock>
  );

  return content;
}
