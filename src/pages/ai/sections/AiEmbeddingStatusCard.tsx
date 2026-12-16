import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, CircleAlert } from "lucide-react";
import { axiosErrorDetail } from "@/api/http";
import type { LlmEmbeddingStatus } from "@/api/pallasTypes";
import { fetchLlmEmbeddingStatus, postLlmEmbeddingBackfill, postLlmEmbeddingProbe } from "@/api/consoleApi";
import StateBlock from "@/components/StateBlock";
import { Button } from "@/components/ui/button";
import { pushConsoleToast } from "@/utils/consoleToast";

const PROVIDER_LABEL: Record<string, string> = {
  stub: "占位向量",
  openai: "OpenAI 兼容服务",
  local: "本机 fastembed",
};

function canUseSemanticVectors(data: LlmEmbeddingStatus | undefined): boolean {
  if (!data?.semantic_available || data.embedding_fallback) return false;
  if (data.embedding_provider === "openai") return data.endpoint_configured !== false;
  if (data.embedding_provider !== "local") return true;
  return data.local_dependency_ready !== false && data.redis_embed_available !== false && data.embed_aux_running !== false;
}

export default function AiEmbeddingStatusCard() {
  const qc = useQueryClient();
  const statusQ = useQuery({
    queryKey: ["llm-embedding-status"],
    queryFn: fetchLlmEmbeddingStatus,
    refetchInterval: 30_000,
  });

  const probe = useMutation({
    mutationFn: () => postLlmEmbeddingProbe("ping"),
    onSuccess: (data) => {
      qc.setQueryData(["llm-embedding-status"], data);
      const success = data.probe_ok && canUseSemanticVectors(data);
      pushConsoleToast(success ? "向量测试成功" : "未能取得语义向量，请查看状态", success ? "ok" : "err");
    },
    onError: (error) => pushConsoleToast(axiosErrorDetail(error) || "向量测试失败", "err"),
  });

  const backfill = useMutation({
    mutationFn: () => postLlmEmbeddingBackfill({ limit: 128 }),
    onSuccess: (data) => {
      if (!data.available) {
        pushConsoleToast(data.reason || "当前未启用语义检索，无需回填向量", "err");
        return;
      }
      const errorSuffix = data.error ? `；${data.error}` : "";
      pushConsoleToast(
        `已回填 ${data.updated} 条记忆向量，剩余 ${data.remaining} 条${errorSuffix}`,
        data.error ? "err" : "ok",
      );
      void qc.invalidateQueries({ queryKey: ["llm-embedding-status"] });
    },
    onError: (error) => pushConsoleToast(axiosErrorDetail(error) || "回填记忆向量失败", "err"),
  });

  const data = statusQ.data;
  const provider = data?.embedding_provider;
  const ready = canUseSemanticVectors(data);
  const probeSucceeded = ready && data?.probe_ok === true;
  const state = probeSucceeded ? "向量测试成功"
    : ready ? "语义检索已配置" : "语义检索暂不可用";
  const hint = provider === "openai" && data?.endpoint_configured === false
    ? "远程接口尚未配置。请在下方「向量接入」检查提供方或接口地址。"
    : provider === "local" && data?.local_dependency_ready === false
      ? "Bot 尚未安装本机向量依赖 fastembed。"
      : provider === "local" && data?.redis_embed_available === false
        ? "本机向量服务需要 Redis，目前未连通。"
        : provider === "local" && data?.embed_aux_running === false
          ? "本机向量服务未运行，请检查 Bot 的向量辅助进程。"
          : "无法生成语义向量时，仍可用关键词匹配记忆。";

  return (
    <section aria-label="向量状态" className="min-w-0 space-y-2 rounded-pallas-lg border border-pallas-border px-3 py-3 sm:px-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <h2 className="flex items-center gap-2 text-sm font-semibold"><Activity className="size-4" aria-hidden />向量状态</h2>
          <p className="text-xs text-muted-foreground">下方展示已保存的配置和最近一次运行状态。测试会发送一段固定文本，使用远程服务时可能计费。</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" disabled={probe.isPending || backfill.isPending || statusQ.isLoading} onClick={() => probe.mutate()}>
            {probe.isPending ? "测试中…" : "测试向量"}
          </Button>
          <Button size="sm" variant="outline" disabled={!ready || backfill.isPending || statusQ.isLoading} onClick={() => backfill.mutate()}>
            {backfill.isPending ? "回填中…" : "回填记忆向量"}
          </Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">回填会为缺失或模型不一致的历史记忆补写向量，每次最多处理 128 条；尚未补写的记忆仍会按关键词匹配。</p>
      <StateBlock loading={statusQ.isLoading} error={statusQ.error} empty={!data} emptyText="当前 Bot 未返回向量状态。">
        <p role="status" className={ready ? "text-sm font-medium" : "flex items-center gap-1.5 text-sm font-medium text-amber-700 dark:text-amber-400"}>
          {!ready && <CircleAlert className="size-4 shrink-0" aria-hidden />}{state}
        </p>
        <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {provider && <div><dt className="mr-1 inline text-muted-foreground">提供方</dt><dd className="inline">{PROVIDER_LABEL[provider] ?? provider}</dd></div>}
          {(data?.resolved_model || data?.embedding_model) && <div className="break-all"><dt className="mr-1 inline text-muted-foreground">模型</dt><dd className="inline">{data.resolved_model || data.embedding_model}</dd></div>}
          {data?.endpoint_provider_id && <div className="break-all"><dt className="mr-1 inline text-muted-foreground">线路</dt><dd className="inline">{data.endpoint_provider_id}</dd></div>}
          {data?.probe_ms != null && <div><dt className="mr-1 inline text-muted-foreground">最近测试</dt><dd className="inline">{probeSucceeded ? "成功" : "未取得语义向量"}{probeSucceeded && data.probe_dims != null ? ` · ${data.probe_dims} 维` : ""} · {data.probe_ms} ms</dd></div>}
        </dl>
        {!ready && <p className="text-xs text-muted-foreground">{hint}</p>}
        {data?.embedding_error && <details className="min-w-0 text-xs text-muted-foreground"><summary className="cursor-pointer">查看错误详情</summary><p className="mt-1 break-all">{data.embedding_error}</p></details>}
      </StateBlock>
    </section>
  );
}
