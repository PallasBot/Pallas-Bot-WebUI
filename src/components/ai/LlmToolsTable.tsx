import { useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Eye, RotateCcw, Save, Server, Wrench } from "lucide-react";
import { patchLlmToolOverride, previewLlmToolIntent } from "@/api/console";
import type { LlmToolCatalogItem, LlmToolOverridePatch } from "@/api/pallasTypes";
import SegTabs from "@/components/SegTabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import AiSearchInput from "@/components/ai/AiSearchInput";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import { pushConsoleToast } from "@/utils/consoleToast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const SOURCE_LABEL: Record<string, string> = {
  builtin: "内置",
  plugin_command: "插件命令",
  mcp: "MCP",
};

const DISABLED_REASON_LABEL: Record<string, string> = {
  tools_disabled: "总开关关闭",
  blacklisted: "黑名单",
  arknights_kb_disabled: "方舟知识库关闭",
  prts_corpus_disabled: "PRTS 语料关闭",
  plugin_not_in_process: "本进程未加载（Worker 侧可用）",
  override_disabled: "已手动停用",
  mcp_server_disabled: "服务器已停用",
};

/** visible / deferred → 面向维护者的短标签（列表）与完整说明（编辑）。 */
const VISIBILITY_SHORT: Record<string, string> = {
  visible: "相关即带",
  deferred: "触发才带",
};

const VISIBILITY_OPTION_LABEL: Record<string, string> = {
  visible: "话题相关就带上",
  deferred: "说到触发词才带上",
};

function visibilityShort(raw: string | undefined): string {
  const key = (raw || "visible").trim() || "visible";
  return VISIBILITY_SHORT[key] || key;
}

function labelOf(map: Record<string, string>, raw: string | undefined, fallback = "—") {
  const key = (raw || "").trim();
  if (!key) return fallback;
  return map[key] || key;
}

function asTool(row: Record<string, unknown> | LlmToolCatalogItem): LlmToolCatalogItem {
  const overrideRaw = row.override;
  const override =
    overrideRaw && typeof overrideRaw === "object"
      ? (overrideRaw as LlmToolCatalogItem["override"])
      : null;
  return {
    name: String(row.name || ""),
    description: row.description != null ? String(row.description) : undefined,
    parameters: row.parameters && typeof row.parameters === "object" && !Array.isArray(row.parameters)
      ? row.parameters as Record<string, unknown> : undefined,
    source: row.source != null ? String(row.source) : undefined,
    domains: Array.isArray(row.domains) ? row.domains.map((d) => String(d)) : [],
    capabilities: Array.isArray(row.capabilities) ? row.capabilities.map((c) => String(c)) : [],
    command_id: row.command_id != null ? String(row.command_id) : undefined,
    plugin_name: row.plugin_name != null ? String(row.plugin_name) : undefined,
    provider_name: row.provider_name != null ? String(row.provider_name) : undefined,
    mcp_server_id: row.mcp_server_id != null ? String(row.mcp_server_id) : undefined,
    eligible: Boolean(row.eligible),
    disabled_reason: row.disabled_reason != null ? String(row.disabled_reason) : null,
    hints: Array.isArray(row.hints) ? row.hints.map((h) => String(h)) : [],
    effective_hints: Array.isArray(row.effective_hints)
      ? row.effective_hints.map((h) => String(h))
      : [],
    visibility: row.visibility != null ? String(row.visibility) : "visible",
    declared_visibility:
      row.declared_visibility != null ? String(row.declared_visibility) : "visible",
    override,
  };
}

function ToolStatus({ row }: { row: LlmToolCatalogItem }) {
  return row.eligible ? (
    <span className="font-medium text-[var(--success)]">可调用</span>
  ) : (
    <span className="text-amber-700 dark:text-amber-400">{labelOf(DISABLED_REASON_LABEL, row.disabled_reason || undefined, "不可用")}</span>
  );
}

export function IntentPreviewBox() {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: (value: string) => previewLlmToolIntent(value),
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : "预览失败");
    },
    onSuccess: () => setError(null),
  });
  const preview = mutation.data;

  return (
    <div className="space-y-2 rounded-[var(--radius-control,8px)] border p-3">
      <div className="text-sm font-medium">工具匹配预览</div>
      <p className="text-xs text-muted-foreground">预览只显示匹配结果，不会授权或执行工具</p>
      <div className="flex flex-col gap-2 min-[561px]:flex-row min-[561px]:items-center">
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="输入要检查的消息"
          placeholder="例如：怎么查活动时间？"
          className="h-[var(--console-compact-row-height,36px)] min-h-[var(--console-compact-row-height,36px)] text-xs min-[561px]:flex-1"
          onKeyDown={(e) => {
            if (e.key === "Enter" && text.trim()) mutation.mutate(text.trim());
          }}
        />
        <Button
          type="button"
          size="sm"
          className="shrink-0"
          icon={Eye}
          disabled={!text.trim() || mutation.isPending}
          onClick={() => mutation.mutate(text.trim())}
        >
          {mutation.isPending ? "预览中…" : "预览"}
        </Button>
      </div>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      {preview ? (
        <div className="space-y-1 text-xs text-muted-foreground">
          <p>
            命中域：
            <span className="text-pallas-foreground">
              {(preview.domains || []).join(", ") || (preview.selective_empty ? "不向模型提供工具" : "—")}
            </span>
          </p>
          {(preview.structure_domains || []).length ? (
            <p>结构召回：{(preview.structure_domains || []).join(", ")}</p>
          ) : null}
          <p>
            将下发 {preview.schema_count ?? 0} 个工具
            {(preview.schema_tools || []).length
              ? `：${(preview.schema_tools || []).slice(0, 8).join(", ")}${(preview.schema_tools || []).length > 8 ? "…" : ""}`
              : ""}
          </p>
        </div>
      ) : null}
    </div>
  );
}

type ToolDraft = {
  description: string;
  hints: string;
  visibility: "default" | "visible" | "deferred";
  disabled: boolean;
};

const DEFAULT_DRAFT: ToolDraft = { description: "", hints: "", visibility: "default", disabled: false };

function draftFor(row: LlmToolCatalogItem): ToolDraft {
  const visibility = row.override?.visibility;
  return {
    description: row.override?.description ?? "",
    hints: (row.override?.hints ?? []).join("\n"),
    visibility: visibility === "visible" || visibility === "deferred" ? visibility : "default",
    disabled: Boolean(row.override?.disabled),
  };
}

function parseHints(value: string) {
  return value.split(/[,，\n]/).map((item) => item.trim()).filter(Boolean);
}

function changedFields(initial: ToolDraft, draft: ToolDraft): LlmToolOverridePatch {
  const patch: LlmToolOverridePatch = {};
  if (initial.description.trim() !== draft.description.trim()) patch.description = draft.description.trim() || null;
  const hints = parseHints(draft.hints);
  if (JSON.stringify(parseHints(initial.hints)) !== JSON.stringify(hints)) patch.hints = hints.length ? hints : null;
  if (initial.visibility !== draft.visibility) patch.visibility = draft.visibility === "default" ? null : draft.visibility;
  if (initial.disabled !== draft.disabled) patch.disabled = draft.disabled ? true : null;
  return patch;
}

function ToolDetailDialog({ row, onClose, onSaved, onRestoreFocus }: {
  row: LlmToolCatalogItem;
  onClose: () => void;
  onSaved: () => void;
  onRestoreFocus: () => void;
}) {
  const [initial] = useState(() => draftFor(row));
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConsoleConfirm();
  const patch = changedFields(initial, draft);
  const dirty = Object.keys(patch).length > 0;
  const hasOverrides = Object.keys(changedFields(DEFAULT_DRAFT, draft)).length > 0;
  const mutation = useMutation({
    mutationFn: (value: LlmToolOverridePatch) => patchLlmToolOverride(row.name, value),
    onSuccess: () => onSaved(),
    onError: (err: unknown) => setError(err instanceof Error ? err.message : "保存失败"),
  });
  const busy = mutation.isPending;
  const update = <K extends keyof ToolDraft>(key: K, value: ToolDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  async function requestClose() {
    if (busy) return;
    if (dirty && !(await confirm({
      title: "放弃工具设置草稿？",
      subtitle: "未保存的修改会丢失",
      confirmLabel: "放弃草稿",
      confirmVariant: "default",
      hideConfirmIcon: true,
    }))) return;
    onClose();
  }

  const source = labelOf(SOURCE_LABEL, row.source);
  const origin = row.plugin_name || row.provider_name || row.mcp_server_id || row.command_id;
  const parameters = row.parameters;
  return (
    <>
      <Dialog open onOpenChange={(open) => { if (!open) void requestClose(); }}>
        <DialogContent className="max-h-[min(860px,calc(100dvh-32px))] w-[min(640px,calc(100vw-32px))] gap-0 overflow-hidden p-0"
          onCloseAutoFocus={(event) => { event.preventDefault(); onRestoreFocus(); }}
          onPointerDownOutside={(event) => { if (dirty || busy) event.preventDefault(); }}
          onEscapeKeyDown={(event) => { if (busy) event.preventDefault(); }}>
          <DialogHeader className="shrink-0 border-b border-b-[var(--surface-divider)] px-4 py-4 pr-12 sm:px-5">
            <DialogTitle className="flex items-center gap-2"><Wrench className="size-5 shrink-0" aria-hidden />工具详情</DialogTitle>
            <DialogDescription className="break-all font-mono">{row.name}</DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
            <section className="space-y-2.5" aria-label="工具信息">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-medium">{source}</span>
                  {origin && <span className="break-all text-muted-foreground">{origin}</span>}
                </div>
                <ToolStatus row={row} />
              </div>
              {(row.domains?.length || row.capabilities?.length) ? (
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
                  {!!row.domains?.length && <><dt className="text-muted-foreground">领域</dt><dd className="break-words">{row.domains.join("、")}</dd></>}
                  {!!row.capabilities?.length && <><dt className="text-muted-foreground">能力</dt><dd className="break-words">{row.capabilities.join("、")}</dd></>}
                </dl>
              ) : null}
              <div className="rounded-pallas-md bg-pallas-muted/30 p-3">
                <div className="mb-1 text-xs font-medium text-muted-foreground">当前工具说明</div>
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{row.description || "暂无说明"}</p>
              </div>
              {parameters && (
                <details className="rounded-pallas-md border border-pallas-border px-3 py-2.5">
                  <summary className="cursor-pointer text-sm font-medium">调用参数（只读）</summary>
                  <pre className="mt-2 whitespace-pre-wrap break-all text-xs text-muted-foreground">{JSON.stringify(parameters, null, 2)}</pre>
                </details>
              )}
            </section>
            <section className="space-y-3 border-t border-t-[var(--surface-divider)] pt-4" aria-label="工具设置">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">工具设置</h3>
                <Button type="button" variant="ghost" size="sm" icon={RotateCcw} disabled={!hasOverrides || busy}
                  onClick={() => setDraft(DEFAULT_DRAFT)}>恢复默认</Button>
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-1">
                  <label htmlFor="tool-detail-enabled" className="text-sm font-medium">启用工具</label>
                  <p className="text-xs text-muted-foreground">仍受全局规则、群聊权限及确认规则限制</p>
                </div>
                <Switch id="tool-detail-enabled" aria-label="启用工具" checked={!draft.disabled}
                  disabled={busy} onCheckedChange={(enabled) => update("disabled", !enabled)} />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="tool-detail-description" className="text-sm font-medium">自定义说明</label>
                <Textarea id="tool-detail-description" rows={3} value={draft.description} disabled={busy}
                  onChange={(event) => update("description", event.target.value)} placeholder="留空使用默认说明" />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="tool-detail-hints" className="text-sm font-medium">触发词</label>
                <Textarea id="tool-detail-hints" rows={2} className="min-h-14" value={draft.hints} disabled={busy}
                  onChange={(event) => update("hints", event.target.value)} placeholder="留空使用默认触发词，逗号或换行分隔" />
                <p className="break-words text-xs text-muted-foreground">默认：{row.hints?.join("、") || "无"}</p>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="tool-detail-visibility" className="text-sm font-medium">调用时机</label>
                <Select value={draft.visibility} onValueChange={(value) => update("visibility", value as ToolDraft["visibility"])} disabled={busy}>
                  <SelectTrigger id="tool-detail-visibility"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">使用默认（{visibilityShort(row.declared_visibility)}）</SelectItem>
                    <SelectItem value="visible">{VISIBILITY_OPTION_LABEL.visible}</SelectItem>
                    <SelectItem value="deferred">{VISIBILITY_OPTION_LABEL.deferred}</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  {(draft.visibility === "default" ? row.declared_visibility : draft.visibility) === "deferred"
                    ? "命中触发词或模型主动查找时才提供工具"
                    : "话题与工具领域相关时提供工具"}
                </p>
              </div>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            </section>
          </div>
          <DialogFooter className="shrink-0 flex-row flex-wrap items-center justify-end gap-2 border-t border-t-[var(--surface-divider)] px-4 py-3 sm:px-5">
            <Button type="button" variant="outline" onClick={() => void requestClose()} disabled={busy}>{dirty ? "取消" : "返回"}</Button>
            <Button type="button" icon={Save} iconMotion="scale" disabled={!dirty || busy}
              onClick={() => { setError(null); mutation.mutate(patch); }}>{busy ? "保存中…" : "保存设置"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {confirmDialog}
    </>
  );
}

export default function LlmToolsTable({ items, onManageMcp }: {
  onManageMcp?: () => void;
  items: Array<Record<string, unknown> | LlmToolCatalogItem>;
}) {
  const queryClient = useQueryClient();
  const allRows = useMemo(() => items.map(asTool).filter((row) => row.name), [items]);
  const [source, setSource] = useState("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<LlmToolCatalogItem | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const term = search.trim().toLowerCase();
  const rows = allRows.filter((row) => (source === "all" || row.source === source) && (!term ||
    [row.name, row.description, row.plugin_name, row.provider_name, row.mcp_server_id, row.command_id,
      ...(row.domains ?? []), ...(row.effective_hints ?? [])].some((value) => value?.toLowerCase().includes(term))));
  const eligibleCount = rows.filter((row) => row.eligible).length;

  function restoreFocus() {
    if (openerRef.current?.isConnected) openerRef.current.focus({ preventScroll: true });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegTabs size="toolbar" tone="inset" ariaLabel="工具来源" value={source} onValueChange={setSource}
          fullOnNarrow
          options={[{value:"all",label:"全部"}, {value:"builtin",label:"内置"}, {value:"plugin_command",label:"插件命令"}, {value:"mcp",label:"MCP"}]} />
        <AiSearchInput className="w-full sm:w-64" aria-label="搜索工具" placeholder="搜索工具、说明或触发词"
          value={search} onValueChange={setSearch} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="tabular-nums">共 {rows.length} 个工具 · {eligibleCount} 个符合当前配置</span>
      </div>
      {!rows.length ? (
        <div className="space-y-2 rounded-pallas-md border border-[var(--foundation-panel-edge)] p-4 text-center text-sm text-muted-foreground">
          <p>{term ? "没有匹配的工具" : allRows.length ? "该来源暂无工具" : "暂无已注册的工具"}</p>
          {onManageMcp && !term && (source === "mcp" || (source === "all" && !allRows.length)) && <>
            <p className="text-xs">在 MCP 服务器中添加外部工具源或检查注册状态</p>
            <Button type="button" variant="outline" icon={Server} onClick={onManageMcp}>管理 MCP 服务器</Button>
          </>}
        </div>
      ) : (
        <ul aria-label="工具列表" className="divide-y divide-[var(--surface-divider)] overflow-hidden rounded-pallas-lg border border-[var(--foundation-panel-edge)]">
          {rows.map((row) => (
            <li key={row.name}>
              <button type="button" aria-label={`工具详情：${row.name}`}
                onClick={(event) => { openerRef.current = event.currentTarget; setSelected(row); }}
                className="flex w-full min-w-0 items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-pallas-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                <Wrench className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="grid min-w-0 flex-1 gap-1.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4">
                  <span className="min-w-0">
                    <span className="block break-all font-mono text-sm font-medium">{row.name}</span>
                    {row.description && <span className="mt-1 line-clamp-2 break-words text-xs text-muted-foreground">{row.description}</span>}
                  </span>
                  <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground sm:justify-end">
                    <span>{labelOf(SOURCE_LABEL, row.source)}</span>
                    <span>{visibilityShort(row.visibility)}</span>
                    <ToolStatus row={row} />
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      {selected && <ToolDetailDialog key={selected.name} row={selected} onClose={() => setSelected(null)}
        onRestoreFocus={restoreFocus} onSaved={() => {
          void queryClient.invalidateQueries({ queryKey: ["llm-tools-catalog"] });
          pushConsoleToast("工具设置已保存", "ok");
          setSelected(null);
        }} />}
    </div>
  );
}
