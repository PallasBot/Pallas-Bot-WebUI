import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, CircleDot } from "lucide-react";
import { Link } from "react-router-dom";
import { fetchCommonConfig, fetchLlmProvidersConfig, type PluginConfigField } from "@/api/console";
import { fetchLlmEmbeddingStatus } from "@/api/consoleApi";

type ChecklistStatus = "ok" | "warn" | "error";

type ChecklistItem = {
  id: string;
  title: string;
  status: ChecklistStatus;
  message: string;
  to: string;
  linkLabel: string;
};

function fieldFlag(field: PluginConfigField | undefined): boolean {
  const raw = field?.current;
  if (typeof raw === "boolean") return raw;
  const text = String(raw ?? "").trim().toLowerCase();
  return text === "true" || text === "1" || text === "on" || text === "yes";
}

function fieldSet(field: PluginConfigField | undefined): boolean {
  const raw = field?.current;
  if (raw == null) return false;
  if (Array.isArray(raw)) return raw.length > 0;
  return String(raw).trim().length > 0;
}

export function buildAiSetupChecklist({
  fields,
  providers,
  embedding,
}: {
  fields: Record<string, PluginConfigField>;
  providers: Awaited<ReturnType<typeof fetchLlmProvidersConfig>> | undefined;
  embedding: Awaited<ReturnType<typeof fetchLlmEmbeddingStatus>> | undefined;
}): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  const providerRows = (providers?.providers ?? []).filter((row) => row.enabled);
  const providerReady = providerRows.some((row) => Boolean(row.default_model || row.base_url || row.base_url === "" && row.id));
  items.push(providerReady
    ? { id: "provider", title: "模型提供方", status: "ok", message: `已启用 ${providerRows.length} 个提供方`, to: "/ai/config/provider", linkLabel: "管理提供方" }
    : { id: "provider", title: "模型提供方", status: "error", message: "还没有启用的模型提供方", to: "/ai/config/provider", linkLabel: "去配置" });

  const taskRouting = providers?.routing?.tasks ?? {};
  const routingReady = Object.values(taskRouting).some((value) => String(value || "").trim());
  items.push(routingReady
    ? { id: "routing", title: "任务编排", status: "ok", message: "已选择任务模型", to: "/ai/config/provider?panel=tasks", linkLabel: "查看编排" }
    : { id: "routing", title: "任务编排", status: "warn", message: "尚未为任务选择模型，将使用默认提供方", to: "/ai/config/provider?panel=tasks", linkLabel: "去选择" });

  const chatEnabled = fieldFlag(fields.llm_chat_enabled);
  items.push(chatEnabled
    ? { id: "chat", title: "智能对话总闸", status: "ok", message: "智能对话已开启", to: "/ai/config/dialogue", linkLabel: "查看策略" }
    : { id: "chat", title: "智能对话总闸", status: "warn", message: "智能对话尚未开启", to: "/ai/config/dialogue", linkLabel: "去开启" });

  const memoryEnabled = fieldFlag(fields.llm_memory_rag_enabled);
  const semanticReady = Boolean(embedding?.semantic_available && !embedding?.embedding_fallback);
  items.push(memoryEnabled
    ? semanticReady
      ? { id: "memory", title: "记忆与向量检索", status: "ok", message: "记忆检索与语义检索可用", to: "/ai/memory?view=settings", linkLabel: "记忆设置" }
      : { id: "memory", title: "记忆与向量检索", status: "warn", message: "记忆已开启，但当前仅关键词或语义服务未就绪", to: "/ai/memory?view=settings", linkLabel: "检查设置" }
    : { id: "memory", title: "记忆与向量检索", status: "warn", message: "回复时不会检索记忆", to: "/ai/memory?view=settings", linkLabel: "去开启" });

  const toolsEnabled = fieldFlag(fields.llm_tools_enabled);
  const searchReady = ["keenable_api_key", "deepseek_search_api_key", "tavily_api_key", "web_search_api_url"]
    .some((key) => fieldSet(fields[key]));
  items.push(toolsEnabled
    ? searchReady
      ? { id: "tools", title: "工具与联网搜索", status: "ok", message: "工具已开启，搜索服务已配置", to: "/ai/config/dialogue?panel=search", linkLabel: "搜索设置" }
      : { id: "tools", title: "工具与联网搜索", status: "warn", message: "工具已开启，但尚未配置联网搜索服务", to: "/ai/config/dialogue?panel=search", linkLabel: "去配置" }
    : { id: "tools", title: "工具与联网搜索", status: "warn", message: "对话工具调用未开启", to: "/ai/config/dialogue?panel=tools", linkLabel: "工具策略" });
  return items;
}

const STATUS_ICONS = {
  ok: CheckCircle2,
  warn: CircleAlert,
  error: CircleAlert,
} as const;

export default function AiSetupChecklist() {
  const fieldsQ = useQuery({
    queryKey: ["common-config", "llm"],
    queryFn: () => fetchCommonConfig("llm"),
  });
  const providersQ = useQuery({
    queryKey: ["llm-providers-config"],
    queryFn: fetchLlmProvidersConfig,
  });
  const embeddingQ = useQuery({
    queryKey: ["llm-embedding-status"],
    queryFn: fetchLlmEmbeddingStatus,
  });
  if (fieldsQ.isError && providersQ.isError && embeddingQ.isError) return null;
  const fields = Object.fromEntries((fieldsQ.data?.fields ?? []).map((field) => [field.name, field]));
  const items = buildAiSetupChecklist({ fields, providers: providersQ.data, embedding: embeddingQ.data });
  const issues = items.filter((item) => item.status !== "ok").length;
  return (
    <section aria-label="AI 配置检查" className="mb-4 rounded-pallas-lg border px-3 py-3 sm:px-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">AI 配置检查</h2>
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          {issues ? <CircleDot className="size-3.5" aria-hidden /> : <CheckCircle2 className="size-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden />}
          {issues ? `${issues} 项待确认` : "基础配置已就绪"}
        </span>
      </div>
      <ul className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => {
          const Icon = STATUS_ICONS[item.status];
          return (
            <li key={item.id} className="flex min-w-0 items-start gap-2 rounded-pallas-md border px-2.5 py-2 text-sm">
              <Icon className={`mt-0.5 size-4 shrink-0 ${item.status === "ok" ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}`} aria-hidden />
              <div className="min-w-0 flex-1">
                <div className="font-medium">{item.title}</div>
                <p className="text-xs leading-relaxed text-muted-foreground">{item.message}</p>
                <Link to={item.to} className="mt-1 inline-flex text-xs font-medium underline underline-offset-2">{item.linkLabel}</Link>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
