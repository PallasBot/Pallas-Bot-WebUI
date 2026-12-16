import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import type {
  ConversationKernelKnowledgeSource,
  KnowledgeSourceDetail,
  KnowledgeSourceRetrieveData,
} from "@/api/pallasTypes";
import { ChevronRight, FileText, Search } from "lucide-react";
import {
  fetchConversationKernelKnowledgeSourceDetail,
  postConversationKernelKnowledgeSourceRetrieve,
} from "@/api/console";
import { axiosErrorDetail } from "@/api/http";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import StateBlock from "@/components/StateBlock";

const ORIGIN_LABEL: Record<string, string> = {
  builtin: "内置",
  plugin: "插件",
};

const SCOPE_LABEL: Record<string, string> = {
  global: "全局",
  group: "群",
  user: "用户",
};

const RETRIEVAL_LABEL: Record<string, string> = {
  prompt_inject: "带入对话",
  metadata_only: "仅登记信息",
  tool_only: "工具调用",
  tool: "工具调用",
};

function labelOf(map: Record<string, string>, raw: string | undefined, fallback = "—") {
  const key = (raw || "").trim();
  if (!key) return fallback;
  return map[key] || key;
}

function asSource(row: Record<string, unknown> | ConversationKernelKnowledgeSource): ConversationKernelKnowledgeSource {
  return {
    source_id: String(row.source_id || ""),
    title: String(row.title || row.source_id || "未命名"),
    description: row.description != null ? String(row.description) : undefined,
    scope: row.scope != null ? String(row.scope) : undefined,
    retrieval_mode: row.retrieval_mode != null ? String(row.retrieval_mode) : undefined,
    origin: row.origin != null ? String(row.origin) : undefined,
    plugin_name: row.plugin_name != null ? String(row.plugin_name) : undefined,
    plugin_title: row.plugin_title != null ? String(row.plugin_title) : undefined,
    default: Boolean(row.default),
    chunk_count: typeof row.chunk_count === "number" ? row.chunk_count : Number(row.chunk_count) || 0,
  };
}

function KnowledgeSourceProbe({
  sourceId,
  defaultTopK,
}: {
  sourceId: string;
  defaultTopK?: number;
}) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<KnowledgeSourceRetrieveData | null>(null);

  useEffect(() => {
    setQuery("");
    setResult(null);
  }, [sourceId]);

  const probeM = useMutation({
    mutationFn: () =>
      postConversationKernelKnowledgeSourceRetrieve({
        query: query.trim(),
        sourceId,
        topK: defaultTopK,
      }),
    onMutate: () => setResult(null),
    onSuccess: (data) => setResult(data),
  });

  const hits = result?.items || [];

  return (
    <div className="space-y-2 border-t pt-4">
      <h4 className="text-sm font-semibold">检索测试</h4>
      <p className="text-xs text-muted-foreground">
        仅查询这个语料源，结果会受最低分数和返回条数限制。不会发送群聊消息。
      </p>
      <form
        className="flex flex-col gap-2 max-[560px]:gap-2 sm:flex-row sm:items-center"
        onSubmit={(e) => {
          e.preventDefault();
          if (!query.trim() || probeM.isPending) return;
          probeM.mutate();
        }}
      >
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="测试问题"
          placeholder="输入一个问题"
          className="min-w-0 flex-1"
        />
        <Button
          type="submit"
          size="sm"
          className="shrink-0"
          icon={Search}
          disabled={!query.trim() || probeM.isPending}
        >
          {probeM.isPending ? "检索中…" : "测试检索"}
        </Button>
      </form>
      {probeM.isError ? (
        <p role="alert" className="text-xs text-destructive">{axiosErrorDetail(probeM.error)}</p>
      ) : null}
      {result ? (
        <div className="space-y-2">
          <div role="status" className="text-xs text-muted-foreground">
            {result.enabled === false ? (
              <span>通用语料检索当前未启用。</span>
            ) : (
              <>
                命中 <span className="tabular-nums text-pallas-foreground">{result.count ?? hits.length}</span> 条
                {result.min_score != null && result.min_score > 0 ? (
                  <>
                    {" "}
                    · 最低分数 <span className="tabular-nums">{result.min_score}</span>
                  </>
                ) : null}
              </>
            )}
          </div>
          {hits.length ? (
            <ul className="flex flex-col gap-2" aria-label="检索命中">
              {hits.map((hit, idx) => (
                <li
                  key={`${hit.source_id}-${hit.title}-${idx}`}
                  className="rounded-[var(--radius-control,8px)] border p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 font-medium">{hit.title || "未命名"}</div>
                    {hit.score != null ? <span className="shrink-0 text-xs tabular-nums text-muted-foreground">得分 {hit.score}</span> : null}
                  </div>
                  {hit.content ? (
                    <p className="mt-2 whitespace-pre-wrap [overflow-wrap:anywhere] text-xs leading-relaxed text-muted-foreground">
                      {hit.content}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : result.enabled !== false ? (
            <p className="text-sm text-muted-foreground">无命中。</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function KnowledgeSourceDetailBody({ detail }: { detail: KnowledgeSourceDetail }) {
  const chunks = detail.chunks_preview || [];
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-2.5 rounded-pallas-lg border border-pallas-border px-3 py-2.5 sm:grid-cols-3">
        {[
          ["来源", detail.plugin_title || detail.plugin_name || labelOf(ORIGIN_LABEL, detail.origin)],
          ["范围", labelOf(SCOPE_LABEL, detail.scope)],
          ["使用方式", labelOf(RETRIEVAL_LABEL, detail.retrieval_mode)],
          ["最多返回", detail.top_k == null ? "—" : `${detail.top_k} 条`],
          ["单条截断长度", detail.max_chunk_len == null ? "—" : `${detail.max_chunk_len} 字符`],
        ].map(([name, value]) => (
          <div key={name} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{name}</dt>
            <dd className="break-words text-sm tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {detail.description ? (
        <p className="text-sm leading-relaxed text-muted-foreground">{detail.description}</p>
      ) : null}

      <KnowledgeSourceProbe sourceId={detail.source_id} defaultTopK={detail.top_k} />

      <div className="space-y-2 border-t pt-4">
        <h4 className="text-sm font-semibold">条目预览</h4>
        <div className="text-xs text-muted-foreground">
          共 <span className="tabular-nums text-pallas-foreground">{detail.chunk_count ?? 0}</span> 条
          {chunks.length ? (
            <>
              ，预览前 <span className="tabular-nums text-pallas-foreground">{chunks.length}</span> 条
            </>
          ) : null}
          {detail.chunks_preview_truncated ? "（已截断）" : null}
        </div>
        {chunks.length ? (
          <ul className="flex flex-col gap-2.5" aria-label="语料条目预览">
            {chunks.map((chunk) => (
              <li
                key={`${chunk.index}-${chunk.title || ""}`}
                className="rounded-[var(--radius-control,8px)] border p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 font-medium">
                    {chunk.title?.trim() || `条目 ${(chunk.index ?? 0) + 1}`}
                  </div>
                  <span className="shrink-0 tabular-nums text-[11px] text-muted-foreground">
                    {chunk.content_len ?? 0} 字
                  </span>
                </div>
                {chunk.keywords ? (
                  <div className="mt-1 text-[11px] text-muted-foreground">关键词：{chunk.keywords}</div>
                ) : null}
                {chunk.content_preview ? (
                  <p className="mt-2 whitespace-pre-wrap [overflow-wrap:anywhere] text-xs leading-relaxed text-muted-foreground">
                    {chunk.content_preview}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">该语料源暂无条目。</p>
        )}
      </div>
    </div>
  );
}

export default function KnowledgeSourcesTable({
  items,
}: {
  items: Array<Record<string, unknown> | ConversationKernelKnowledgeSource>;
}) {
  const rows = items.map(asSource).filter((row) => row.source_id);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const term = search.trim().toLowerCase();
  const visible = term ? rows.filter((row) =>
    [row.title, row.source_id, row.description, row.plugin_title, row.plugin_name,
      labelOf(ORIGIN_LABEL, row.origin), labelOf(SCOPE_LABEL, row.scope), labelOf(RETRIEVAL_LABEL, row.retrieval_mode)]
      .some((text) => text?.toLowerCase().includes(term)),
  ) : rows;

  const detailQ = useQuery({
    queryKey: ["conversation-kernel-knowledge-source-detail", selectedId],
    queryFn: () => fetchConversationKernelKnowledgeSourceDetail(selectedId!),
    enabled: Boolean(selectedId),
  });

  return (
    <div className="space-y-3">
      <header className="flex flex-wrap items-end justify-between gap-2.5">
        <div className="min-w-0 space-y-1">
          <h3 className="text-sm font-semibold">已登记的语料源</h3>
          <p className="text-xs text-muted-foreground">
            这里可以查看 Bot 和插件登记的资料，预览条目并试查。
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input aria-label="筛选语料源" placeholder="按名称、ID 或来源筛选" type="search"
            className="pl-8" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </header>
      <p role="status" className="text-xs tabular-nums text-muted-foreground">
        {term ? `找到 ${visible.length} / ${rows.length} 个语料源` : `共 ${rows.length} 个语料源`}
      </p>
      {visible.length ? (
        <ul aria-label="语料源列表" className="divide-y divide-pallas-border overflow-hidden rounded-pallas-lg border border-pallas-border">
          {visible.map((row) => (
            <li key={row.source_id}>
              <button
                type="button"
                onClick={(event) => {
                  openerRef.current = event.currentTarget;
                  setSelectedId(row.source_id);
                }}
                className="flex min-h-14 w-full min-w-0 items-center gap-2.5 px-3.5 py-2.5 text-left hover:bg-pallas-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <FileText size={16} className="shrink-0 text-muted-foreground" aria-hidden />
                <span className="grid min-w-0 flex-1 gap-1.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-3">
                  <span className="min-w-0">
                    <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                      <span className="max-w-full break-words text-sm font-semibold">{row.title}</span>
                      <span className="min-w-0 truncate font-mono text-[11px] text-muted-foreground" title={row.source_id}>{row.source_id}</span>
                    </span>
                    {row.description ? <span className="mt-0.5 line-clamp-2 break-words text-xs text-muted-foreground">{row.description}</span> : null}
                  </span>
                  <span className="flex min-w-0 flex-wrap gap-x-3 gap-y-0.5 text-xs tabular-nums text-muted-foreground sm:max-w-[16rem] sm:justify-end">
                    <span className="max-w-full truncate" title={row.plugin_title || row.plugin_name}>{row.plugin_title || row.plugin_name || labelOf(ORIGIN_LABEL, row.origin)}</span>
                    {row.scope ? <span>{labelOf(SCOPE_LABEL, row.scope)}</span> : null}
                    {row.retrieval_mode ? <span>{labelOf(RETRIEVAL_LABEL, row.retrieval_mode)}</span> : null}
                    <span className="whitespace-nowrap">{row.chunk_count ?? 0} 条</span>
                    {row.default ? <span className="font-medium text-pallas-foreground">默认</span> : null}
                  </span>
                </span>
                <ChevronRight size={16} className="shrink-0 text-muted-foreground" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="rounded-pallas-lg border border-dashed border-pallas-border py-7 text-center text-sm text-muted-foreground">{term ? "没有匹配的语料源。" : "暂无已登记的语料源。"}</p>}

      <Dialog open={Boolean(selectedId)} onOpenChange={(open) => !open && setSelectedId(null)}>
        <DialogContent onCloseAutoFocus={(event) => {
          if (!openerRef.current?.isConnected) return;
          event.preventDefault();
          openerRef.current.focus();
        }} className="flex max-h-[min(860px,calc(100dvh-32px))] w-[min(640px,calc(100vw-32px))] max-w-[min(640px,calc(100vw-32px))] flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b px-4 py-3 pr-12 text-left sm:px-5">
            <DialogTitle className="truncate">
              {detailQ.data?.title || rows.find((row) => row.source_id === selectedId)?.title || selectedId || "语料源详情"}
            </DialogTitle>
            <DialogDescription className="truncate font-mono text-xs">
              {selectedId}
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
            <StateBlock
              loading={detailQ.isLoading}
              error={detailQ.error}
              empty={!detailQ.isLoading && !detailQ.data}
              emptyText="未找到该语料源。"
            >
              {detailQ.data ? <KnowledgeSourceDetailBody detail={detailQ.data} /> : null}
            </StateBlock>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
