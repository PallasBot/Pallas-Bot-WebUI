import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, CircleAlert } from "lucide-react";
import { axiosErrorDetail } from "@/api/http";
import type { LlmEmbeddingStatus } from "@/api/pallasTypes";
import { fetchLlmEmbeddingStatus, postLlmEmbeddingBackfill, postLlmEmbeddingProbe } from "@/api/consoleApi";
import { useAiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import AiGovernanceScopeFields from "@/components/ai/AiGovernanceScopeFields";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import StateBlock from "@/components/StateBlock";
import { Button } from "@/components/ui/button";
import { pushConsoleToast } from "@/utils/consoleToast";

const BACKFILL_BATCH = 32;

type BackfillScope = { botId: number; groupId: number };

const PROVIDER_LABEL: Record<string, string> = {
  stub: "仅关键词",
  openai: "OpenAI 兼容服务",
  local: "本地语义检索",
};

function canUseSemanticVectors(data: LlmEmbeddingStatus | undefined): boolean {
  if (!data?.semantic_available || data.embedding_fallback) return false;
  if (data.embedding_provider === "openai") return data.endpoint_configured !== false;
  if (data.embedding_provider !== "local") return true;
  return data.local_dependency_ready !== false && data.embed_aux_running !== false;
}

function setupHint(data?: LlmEmbeddingStatus): string {
  if (data?.embedding_provider === "stub") return "无需安装模型。想按意思查找记忆，可在下方选择本地语义检索。";
  if (data?.embedding_provider === "openai" && data.endpoint_configured === false) {
    return "远程接口尚未配置。请在下方检查服务线路或接口地址。";
  }
  if (data?.embedding_provider === "local") {
    if (data.local_dependency_ready === false) return "在 Bot 项目目录执行 uv sync --inexact --extra embedding-local，再执行 uv run pallas restart -d。";
    if (data.embed_aux_running === false || data.local_stage === "restart") return "请重启 Bot 加载已保存的模型：uv run pallas restart -d。";
    if (data.local_stage === "preparing") return "准备完成后可测试检索。长时间未完成时，请检查下载网络和 data/pallas_embed/logs/embed.log。";
    if (data.local_stage === "failed") return "本地模型加载失败。请检查模型名称、下载网络和 data/pallas_embed/logs/embed.log，再点「重新测试」。";
  }
  return "无法生成语义向量时，仍可用关键词匹配记忆。";
}

export default function AiEmbeddingStatusCard() {
  const qc = useQueryClient();
  const { scope } = useAiGovernanceScope();
  const { confirm, confirmDialog } = useConsoleConfirm();
  const statusQ = useQuery({
    queryKey: ["llm-embedding-status"],
    queryFn: fetchLlmEmbeddingStatus,
    refetchInterval: (query) => query.state.data?.local_stage === "preparing" ? 3000 : 30_000,
  });

  const probe = useMutation({
    mutationFn: () => postLlmEmbeddingProbe("小明喜欢什么水果？"),
    onSuccess: (data) => {
      qc.setQueryData(["llm-embedding-status"], data);
      const success = data.probe_ok && canUseSemanticVectors(data);
      pushConsoleToast(success ? "向量测试成功" : "未能取得语义向量，请查看状态", success ? "ok" : "err");
    },
    onError: (error) => pushConsoleToast(axiosErrorDetail(error) || "向量测试失败", "err"),
  });

  const backfill = useMutation({
    mutationFn: (target: BackfillScope) => postLlmEmbeddingBackfill({
      ...target, limit: BACKFILL_BATCH, batchSize: BACKFILL_BATCH,
    }),
    onSuccess: (data, target) => {
      if (!data.available) {
        pushConsoleToast(data.reason || "当前未启用语义检索，无需回填向量", "err");
        return;
      }
      const errorSuffix = data.error ? `；${data.error}` : "";
      pushConsoleToast(
        `群 ${target.groupId}：已回填 ${data.updated} 条，剩余 ${data.remaining} 条${errorSuffix}`,
        data.error ? "err" : "ok",
      );
      void qc.invalidateQueries({ queryKey: ["llm-embedding-status"] });
    },
    onError: (error) => pushConsoleToast(axiosErrorDetail(error) || "回填记忆向量失败", "err"),
  });

  const data = statusQ.data;
  const provider = data?.embedding_provider;
  const ready = canUseSemanticVectors(data);
  const selectedScope = scope?.groupId != null ? { botId: scope.botId, groupId: scope.groupId } : null;
  const currentResult = backfill.variables?.botId === selectedScope?.botId
    && backfill.variables?.groupId === selectedScope?.groupId
    && backfill.data?.available ? backfill.data : null;
  const remote = provider === "openai";
  const destination = data?.endpoint_provider_id
    ? `远程向量服务（${data.endpoint_provider_id}）`
    : "当前配置的远程向量服务";
  const startBackfill = async () => {
    if (!selectedScope || !ready || backfill.isPending || probe.isPending) return;
    const accepted = await confirm({
      title: "回填所选群的记忆向量",
      subtitle: `Bot ${selectedScope.botId} · 群 ${selectedScope.groupId}，本次最多处理 ${BACKFILL_BATCH} 条历史记忆。`,
      ...(remote ? { warnings: [`会将记忆内容发往${destination}计算向量，可能产生费用。`] } : {}),
      confirmLabel: "开始回填",
      confirmVariant: "default",
    });
    if (accepted) backfill.mutate(selectedScope);
  };
  const probeSucceeded = ready && data?.probe_ok === true;
  const keyword = provider === "stub";
  const preparing = data?.local_stage === "preparing";
  const state = keyword ? "正在使用关键词检索" : preparing ? "正在准备本地模型，首次下载可能需要几分钟"
    : probeSucceeded ? "向量测试成功"
    : ready ? "语义检索已配置" : "语义检索暂不可用";

  return (
    <section aria-label="向量状态" className="min-w-0 space-y-3 rounded-pallas-lg border border-pallas-border px-3 py-3 sm:px-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <h2 className="flex items-center gap-2 text-sm font-semibold"><Activity className="size-4" aria-hidden />检索服务状态</h2>
          {!keyword && <p className="text-xs text-muted-foreground">测试使用已保存的配置。{remote ? "会向远程服务发送示例问题，可能计费。" : "用示例问题匹配两条示例记忆，不读取群聊。"}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!keyword && <Button size="sm" variant="outline" disabled={preparing || probe.isPending || backfill.isPending || statusQ.isLoading} onClick={() => probe.mutate()}>
            {probe.isPending ? "测试中…" : data?.probe_ok === false || data?.local_stage === "failed" ? "重新测试" : "测试检索"}
          </Button>}
        </div>
      </div>
      <StateBlock loading={statusQ.isLoading} error={statusQ.error} empty={!data} emptyText="当前 Bot 未返回向量状态。">
        <p role="status" className={ready || keyword || preparing ? "text-sm font-medium" : "flex items-center gap-1.5 text-sm font-medium text-amber-700 dark:text-amber-400"}>
          {!ready && !keyword && !preparing && <CircleAlert className="size-4 shrink-0" aria-hidden />}{state}
        </p>
        <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {provider && <div><dt className="mr-1 inline text-muted-foreground">提供方</dt><dd className="inline">{PROVIDER_LABEL[provider] ?? provider}</dd></div>}
          {!keyword && (data?.resolved_model || data?.embedding_model) && <div className="break-all"><dt className="mr-1 inline text-muted-foreground">模型</dt><dd className="inline">{data.resolved_model || data.embedding_model}</dd></div>}
          {data?.endpoint_provider_id && <div className="break-all"><dt className="mr-1 inline text-muted-foreground">线路</dt><dd className="inline">{data.endpoint_provider_id}</dd></div>}
          {data?.probe_ms != null && <div><dt className="mr-1 inline text-muted-foreground">最近测试</dt><dd className="inline">{probeSucceeded ? "成功" : "未取得语义向量"}{probeSucceeded && data.probe_dims != null ? ` · ${data.probe_dims} 维` : ""} · {data.probe_ms} ms</dd></div>}
        </dl>
        {probeSucceeded && data?.probe_match && <p className="text-sm">“小明喜欢什么水果？”最接近“{data.probe_match}”。</p>}
        {!ready && <p className="break-words text-xs text-muted-foreground">{setupHint(data)}</p>}
        {data?.embedding_error && <details className="min-w-0 text-xs text-muted-foreground"><summary className="cursor-pointer">查看错误详情</summary><p className="mt-1 break-all">{data.embedding_error}</p></details>}
      </StateBlock>
      {ready && <div className="space-y-2 border-t border-pallas-border pt-3">
        {data?.local_stage === "ready" && <p className="text-xs text-muted-foreground">开启记忆和语义检索后，本机会在后台分批补齐各群历史记忆。也可以优先处理指定群。</p>}
        <div>
          <h3 className="text-sm font-medium">补齐历史记忆向量</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            只处理所选 Bot 和群内缺失或模型不匹配的向量。不修改原有记忆，每次最多 {BACKFILL_BATCH} 条。
          </p>
        </div>
        <fieldset disabled={backfill.isPending} className="min-w-0">
          <legend className="sr-only">回填范围</legend>
          <div className="flex flex-wrap items-center gap-2">
            <AiGovernanceScopeFields />
            <Button type="button" size="sm" variant="outline"
              disabled={!ready || !selectedScope || backfill.isPending || probe.isPending || statusQ.isLoading}
              onClick={() => void startBackfill()}>
              {backfill.isPending ? "回填中…" : currentResult?.remaining ? "回填下一批" : "回填所选群"}
            </Button>
          </div>
        </fieldset>
        {!selectedScope ? <p className="text-xs text-muted-foreground">先选 Bot 和群，再开始回填。</p> : null}
        {remote ? <p className="text-xs text-muted-foreground">回填会把历史记忆发往{destination}，可能计费。</p> : null}
        {currentResult && !backfill.isPending ? (
          <p role="status" className="text-xs text-muted-foreground">
            本批已回填 {currentResult.updated} 条，剩余 {currentResult.remaining} 条。
            {currentResult.error ? ` ${currentResult.error}。` : ""}
          </p>
        ) : null}
      </div>}
      {confirmDialog}
    </section>
  );
}
