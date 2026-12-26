import { formatLocalDateTime } from "@/utils/localDateTime";
import useAiConfigSaveRegistration from "@/components/ai/useAiConfigSaveRegistration";
import type { AiConfigSaveStateHandler } from "@/components/ai/aiConfigSaveState";
import { useDraftProtection } from "@/components/DraftProtection";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Globe2, History, RotateCcw, Save } from "lucide-react";
import { axiosErrorDetail } from "@/api/http";
import { postBasePromptClear, postBasePromptContent, postBasePromptEnabled, postBasePromptRestore, postBasePromptSave } from "@/api/console";
import type { BasePromptOverrideData } from "@/api/pallasTypes";
import StateBlock from "@/components/StateBlock";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import { pushConsoleToast } from "@/utils/consoleToast";
import { PersonaPromptLayout, PersonaPromptOptions } from "./PersonaPromptLayout";

type PromptMode = "append" | "replace";
type Draft = { mode: PromptMode; text: string };
type Action =
  | { type: "save"; draft: Draft }
  | { type: "enable"; enabled: boolean }
  | { type: "restore"; id: string }
  | { type: "clear" };

const BASE_MODES = [
  { value: "append", label: "追加规则", description: "保留内置，再加自定义内容" },
  { value: "replace", label: "完整替换", description: "只使用下方的自定义内容" },
] as const;
const contentKey = ["base-prompt-content"];

function formatUpdatedAt(value: string): string {
  const time = Date.parse(value);
  return Number.isFinite(time) ? formatLocalDateTime(new Date(time)) : value || "未保存";
}

export default function BasePromptGovernanceSection({onSaveState}: {onSaveState?: AiConfigSaveStateHandler} = {}) {
  const qc = useQueryClient();
  const { confirm, confirmDialog } = useConsoleConfirm();
  const [local, setLocal] = useState<Draft | null>(null);
  const contentQ = useQuery({ queryKey: contentKey, queryFn: postBasePromptContent });
  const data = contentQ.data;
  const stored: Draft = { mode: data?.mode === "replace" ? "replace" : "append", text: data?.text ?? "" };
  const draft = local ?? stored;
  const dirty = draft.mode !== stored.mode || draft.text !== stored.text;
  useDraftProtection(dirty);
  const active = data?.enabled ?? false;
  const versions = data?.versions ?? [];

  const mutation = useMutation({
    mutationFn: async (action: Action): Promise<BasePromptOverrideData | undefined> => {
      switch (action.type) {
        case "save": return postBasePromptSave(action.draft);
        case "enable": return postBasePromptEnabled(action.enabled);
        case "restore": return postBasePromptRestore(action.id);
        case "clear": await postBasePromptClear(); return undefined;
      }
    },
    onSuccess: async (result, action) => {
      const message = {
        save: "基础提示词已保存",
        enable: "基础提示词状态已更新",
        restore: "已恢复历史版本",
        clear: "已恢复纯内置基础提示词",
      }[action.type];
      if (result) qc.setQueryData<BasePromptOverrideData>(contentKey, (previous) => ({
        builtin_text: previous?.builtin_text,
        ...result,
      }));
      pushConsoleToast(message, "ok");
      await Promise.all([
        ...(result ? [] : [qc.invalidateQueries({ queryKey: contentKey })]),
        qc.invalidateQueries({ queryKey: ["base-prompt-preview"] }),
        qc.invalidateQueries({ queryKey: ["prompt-preview"] }),
        qc.invalidateQueries({ queryKey: ["llm-persona-export"] }),
      ]);
      if (action.type !== "enable") setLocal(null);
    },
    onError: (error) => pushConsoleToast(axiosErrorDetail(error) || "基础提示词更新失败", "err"),
  });
  const busy = mutation.isPending;

  const canSave = !!data && dirty && (draft.mode !== "replace" || !!draft.text.trim()) && !busy;
  const save = async () => {
    if (!canSave) return;
    if (draft.mode === "replace" && !await confirm({
      title: "替换基础提示词",
      subtitle: "启用后，沿用基础提示词的会话会改用下方的自定义内容，不再使用内置文本",
      warnings: ["可关闭自定义，或从版本记录恢复旧内容"],
      confirmLabel: "保存替换文本",
    })) return;
    mutation.mutate({ type: "save", draft });
  };

  useAiConfigSaveRegistration(onSaveState, { dirty: canSave, saving: busy, label: "保存并启用", save: () => void save() });

  return (
    <Card className="ai-persona-card">
      <CardHeader className="ai-persona-card__header">
        <div className="min-w-0 space-y-1">
          <CardTitle withIcon><Globe2 className="size-4" aria-hidden="true" />基础提示词</CardTitle>
          <CardDescription>设置默认角色和语气；未另行替换人设的对话会沿用它</CardDescription>
        </div>
        {data && <Badge variant="outline" size="compact" className="ai-persona-status" role="status">{active ? "自定义已启用" : "使用内置"}</Badge>}
      </CardHeader>
      <CardContent className="ai-persona-card__body">
        <StateBlock loading={contentQ.isLoading} error={!data && contentQ.error}>
          <div className="ai-persona-setting">
            <div className="space-y-1">
              <div className="text-sm font-semibold">启用自定义</div>
              <p className="text-xs text-muted-foreground" id="base-prompt-toggle-hint">
                关闭后使用内置基础提示词，不删除已保存的内容；保存新内容会自动启用
              </p>
            </div>
            <Switch checked={active} disabled={!data?.updated_at || busy} aria-label="启用自定义基础提示词"
              aria-describedby="base-prompt-toggle-hint" onCheckedChange={(enabled) => mutation.mutate({ type: "enable", enabled })} />
          </div>
          {data?.builtin_updated && <p className="text-sm text-muted-foreground">内置提示词已有更新，建议检查自定义内容是否仍合适</p>}
          {data && <details className="ai-persona-builtin">
            <summary>
              <FileText className="size-4" aria-hidden="true" />
              <strong>内置基础提示词</strong>
              <span className="text-xs text-muted-foreground">只读</span>
            </summary>
            <div className="ai-persona-prompt-display">
              {data.builtin_text === undefined ? (
                <p className="text-muted-foreground">当前 Bot 版本不支持在此读取内置正文，更新 Bot 后重试</p>
              ) : data.builtin_text ? (
                <pre>{data.builtin_text}</pre>
              ) : (
                <p className="text-muted-foreground">当前 Bot 未提供内置正文</p>
              )}
            </div>
          </details>}
          <PersonaPromptOptions title="应用方式" options={BASE_MODES} value={draft.mode}
            onChange={(mode) => setLocal({ ...draft, mode })} disabled={busy} />
          <PersonaPromptLayout fieldLabel="自定义基础提示词" fieldHint="在这里写全局都适用的角色设定和语气规则"
            value={draft.text} onChange={(text) => setLocal({ ...draft, text })} disabled={busy}
            placeholder={draft.mode === "append" ? "例如：先给结论，再用一两句话补充" : "输入完整的基础提示词"}
            previewTitle="草稿组合预览" previewHint="预览保存后的组合顺序；草稿还未生效"
            preview={<>
              {draft.mode === "append" && <div className="ai-persona-baseline">
                <strong className="text-sm">内置基础提示词</strong>
                <span className="text-xs text-muted-foreground">先使用上方的只读原文，再追加自定义内容</span>
              </div>}
              {draft.text.trim() ? <pre>{draft.text}</pre> : <p className="text-muted-foreground">尚未填写自定义内容</p>}
            </>} />
          <div className="ai-persona-footer">
            <span className="text-xs text-muted-foreground" role="status">
              {dirty ? "更改未保存" : data?.updated_at ? `上次保存 · ${formatUpdatedAt(data.updated_at)}` : "尚未保存自定义内容"}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {dirty && <Button size="sm" variant="ghost" disabled={busy} onClick={() => setLocal(null)}>放弃草稿</Button>}
              {!onSaveState && <Button size="sm" icon={Save} disabled={!canSave} onClick={() => void save()}>
                {mutation.isPending && mutation.variables.type === "save" ? "保存中…" : "保存并启用"}
              </Button>}
            </div>
          </div>
          {(data?.updated_at || versions.length > 0) && <details className="ai-persona-history">
            <summary><History className="size-4" aria-hidden="true" />版本记录与恢复 <span className="text-xs text-muted-foreground">{versions.length} 个版本</span></summary>
            <div className="space-y-3 pt-3">
              {versions.map((version) => (
                <div key={version.id} className="ai-persona-history__row">
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{version.mode === "append" ? "追加" : "替换"} · {formatUpdatedAt(version.updated_at)}</div>
                    <p className="truncate text-xs text-muted-foreground">{version.text}</p>
                  </div>
                  <Button size="sm" variant="outline" icon={RotateCcw} disabled={busy} onClick={() => void confirm({
                    title: "恢复历史版本",
                    subtitle: "将启用选中的历史版本，并放弃当前未保存的草稿",
                    confirmLabel: "恢复版本",
                  }).then((accepted) => { if (accepted) mutation.mutate({ type: "restore", id: version.id }); })}>恢复</Button>
                </div>
              ))}
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void confirm({
                title: "恢复纯内置提示词",
                subtitle: "将永久删除自定义文本和历史版本，并改用内置基础提示词",
                warnings: ["此操作不能撤销"],
                confirmLabel: "恢复纯内置",
              }).then((accepted) => { if (accepted) mutation.mutate({ type: "clear" }); })}>恢复纯内置</Button>
            </div>
          </details>}
        </StateBlock>
      </CardContent>
      {confirmDialog}
    </Card>
  );
}
