import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, CircleAlert } from "lucide-react";
import { axiosErrorDetail } from "@/api/http";
import type { LlmEmbeddingStatus } from "@/api/pallasTypes";
import { fetchLlmEmbeddingStatus, postLlmEmbeddingProbe } from "@/api/consoleApi";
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
      pushConsoleToast(success ? "向量测试成功" : "向量测试未成功，请查看状态", success ? "ok" : "err");
    },
    onError: (error) => pushConsoleToast(axiosErrorDetail(error) || "向量测试失败", "err"),
  });

  const data = statusQ.data;
  const provider = data?.embedding_provider;
  const ready = canUseSemanticVectors(data);
  const probeSucceeded = ready && data?.probe_ok === true;
  const state = probeSucceeded ? "向量测试成功"
    : ready ? "具备语义检索条件" : "真实向量暂不可用";
  const hint = provider === "openai" && data?.endpoint_configured === false
    ? "远程接口尚未配置。在下方「向量接入」检查线路或接口地址。"
    : provider === "local" && data?.local_dependency_ready === false
      ? "Bot 尚未安装本机向量依赖 fastembed。"
      : provider === "local" && data?.redis_embed_available === false
        ? "本机向量需要 Redis；当前未能连通。"
        : provider === "local" && data?.embed_aux_running === false
          ? "本机向量服务未运行，请检查 Bot 的向量辅助进程。"
          : "真实向量不可用时，记忆候选仍可按关键词排序，但不能按意思相近程度匹配。";

  return (
    <section aria-label="向量状态" className="min-w-0 space-y-2 rounded-pallas-lg border border-pallas-border px-3 py-3 sm:px-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <h2 className="flex items-center gap-2 text-sm font-semibold"><Activity className="size-4" aria-hidden />向量状态</h2>
          <p className="text-xs text-muted-foreground">状态来自已保存的配置与最近运行记录，不等于刚测试过。测试仅发送固定文本，远程线路可能计费。</p>
        </div>
        <Button size="sm" variant="outline" disabled={probe.isPending || statusQ.isLoading} onClick={() => probe.mutate()}>
          {probe.isPending ? "测试中…" : "测试向量"}
        </Button>
      </div>
      <StateBlock loading={statusQ.isLoading} error={statusQ.error} empty={!data} emptyText="当前 Bot 未返回向量状态。">
        <p role="status" className={ready ? "text-sm font-medium" : "flex items-center gap-1.5 text-sm font-medium text-amber-700 dark:text-amber-400"}>
          {!ready && <CircleAlert className="size-4 shrink-0" aria-hidden />}{state}
        </p>
        <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {provider && <div><dt className="mr-1 inline text-muted-foreground">提供方</dt><dd className="inline">{PROVIDER_LABEL[provider] ?? provider}</dd></div>}
          {(data?.resolved_model || data?.embedding_model) && <div className="break-all"><dt className="mr-1 inline text-muted-foreground">模型</dt><dd className="inline">{data.resolved_model || data.embedding_model}</dd></div>}
          {data?.endpoint_provider_id && <div className="break-all"><dt className="mr-1 inline text-muted-foreground">线路</dt><dd className="inline">{data.endpoint_provider_id}</dd></div>}
          {data?.probe_ms != null && <div><dt className="mr-1 inline text-muted-foreground">最近测试</dt><dd className="inline">{probeSucceeded ? "成功" : "未取得真实向量"}{probeSucceeded && data.probe_dims != null ? ` · ${data.probe_dims} 维` : ""} · {data.probe_ms} ms</dd></div>}
        </dl>
        {!ready && <p className="text-xs text-muted-foreground">{hint}</p>}
        {data?.embedding_error && <details className="min-w-0 text-xs text-muted-foreground"><summary className="cursor-pointer">查看错误详情</summary><p className="mt-1 break-all">{data.embedding_error}</p></details>}
      </StateBlock>
    </section>
  );
}
