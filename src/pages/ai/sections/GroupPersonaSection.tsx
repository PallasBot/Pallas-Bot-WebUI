import useAiConfigSaveRegistration from "@/components/ai/useAiConfigSaveRegistration";
import type { AiConfigSaveStateHandler } from "@/components/ai/aiConfigSaveState";
import { useDraftProtection } from "@/components/DraftProtection";
import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, RotateCcw, Save, Users } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { clearGroupPersonaOverride, fetchLlmPromptOverrides, fetchLlmPromptPreview, saveLlmPromptOverrides, type PromptSectionOverride } from "@/api/console";
import { axiosErrorDetail } from "@/api/http";
import { useAiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import AiGovernanceScopeFields from "@/components/ai/AiGovernanceScopeFields";
import StateBlock from "@/components/StateBlock";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { aiWorkspaceLink } from "@/config/aiWorkspaceNav";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import { pushConsoleToast } from "@/utils/consoleToast";
import { PersonaPromptLayout, PersonaPromptOptions } from "./PersonaPromptLayout";

const PERSONA = "persona";
const GROUP_PERSONA_MODES = [
  { value: "append", label: "补充说明", description: "保留原人设，再加本群规则" },
  { value: "replace", label: "替换人设", description: "本群改用下方文字" },
  { value: "disable", label: "停用本段", description: "只停用这段人设，其他提示词不变" },
] as const;

const groupModeLabel = { append: "本群补充", replace: "本群替换", disable: "本群已停用" } as const;

export default function GroupPersonaSection({ visible, onSaveState }: { visible: boolean; onSaveState?: AiConfigSaveStateHandler }) {
  const { scope } = useAiGovernanceScope();
  const { pathname, search } = useLocation();
  const qc = useQueryClient();
  const { confirm, confirmDialog } = useConsoleConfirm();
  const botId = scope?.botId;
  const groupId = scope?.groupId;
  const ready = botId != null && groupId != null;
  const key = `${botId}:${groupId}`;
  const [drafts, setDrafts] = useState<Record<string, PromptSectionOverride>>({});
  const editing = useRef(false);
  const overridesKey = ["prompt-overrides", botId, groupId];
  const previewKey = ["prompt-preview", botId, groupId, "static"];
  const overridesQ = useQuery({
    queryKey: overridesKey,
    queryFn: () => fetchLlmPromptOverrides({ botId: botId!, groupId: groupId! }),
    enabled: visible && ready,
  });
  const previewQ = useQuery({
    queryKey: previewKey,
    queryFn: () => fetchLlmPromptPreview({ botId: botId!, groupId: groupId!, userId: 0, queryText: "" }),
    enabled: visible && ready,
  });
  const stored = overridesQ.data?.[PERSONA];
  const local = drafts[key];
  const draft = local ?? stored ?? { mode: "append", content: "" };
  const dirty = draft.mode !== (stored?.mode ?? "append") || draft.content !== (stored?.content ?? "");
  useDraftProtection(Object.keys(drafts).length > 0);
  const usable = overridesQ.isSuccess;
  const canSave = ready && usable && dirty && (draft.mode === "disable" || !!draft.content.trim());

  const setDraft = (value: PromptSectionOverride) => setDrafts((all) => {
    const next = { ...all };
    if (value.mode === (stored?.mode ?? "append") && value.content === (stored?.content ?? "")) delete next[key];
    else next[key] = value;
    return next;
  });
  const clearDraft = (target: string) => setDrafts((all) => {
    const next = { ...all };
    delete next[target];
    return next;
  });

  const save = useMutation({
    mutationFn: ({ botId, groupId, value }: { botId: number; groupId: number; value: PromptSectionOverride | null }) =>
      value == null
        ? clearGroupPersonaOverride({ botId, groupId })
        : saveLlmPromptOverrides({ botId, groupId, sections: { [PERSONA]: value } }),
    onSuccess: async (data, target) => {
      qc.setQueryData(["prompt-overrides", target.botId, target.groupId], data);
      clearDraft(`${target.botId}:${target.groupId}`);
      pushConsoleToast(target.value == null ? "已恢复继承默认人设" : "群内人设已保存", "ok");
      await qc.invalidateQueries({ queryKey: ["prompt-preview", target.botId, target.groupId] });
    },
    onError: (error) => pushConsoleToast(axiosErrorDetail(error) || "群内人设保存失败", "err"),
    onSettled: () => { editing.current = false; },
  });
  const restore = async () => {
    if (botId == null || groupId == null || !stored || editing.current) return;
    editing.current = true;
    const accepted = await confirm({
      title: "恢复继承默认人设",
      subtitle: `群 ${groupId} 将重新使用默认人设；其他提示词和群聊设置不变`,
      warnings: dirty ? ["这个群尚未保存的草稿也会丢弃"] : undefined,
      confirmLabel: "确认恢复",
    });
    if (accepted) save.mutate({ botId, groupId, value: null });
    else editing.current = false;
  };
  const submit = () => {
    if (!canSave || editing.current || botId == null || groupId == null) return;
    editing.current = true;
    save.mutate({ botId, groupId, value: draft });
  };
  useAiConfigSaveRegistration(onSaveState, { dirty: canSave, saving: save.isPending, label: "保存群内人设", save: submit });
  const section = previewQ.data?.sections.find((item) => item.id === PERSONA);

  return (
    <Card className="ai-persona-card">
      <CardHeader className="ai-persona-card__header">
        <div className="min-w-0 space-y-1">
          <CardTitle className="flex items-center gap-2"><Users className="size-4" aria-hidden="true" />群内人设</CardTitle>
          <CardDescription>同一个 Bot 可以在不同群使用不同的设定，只影响选中的群聊</CardDescription>
        </div>
        {ready && (
          <Link className="console-route-link ai-persona-diagnostics" to={aiWorkspaceLink("/ai/diagnostics", pathname, search)}>
            回复诊断 <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        )}
      </CardHeader>
      <div className="ai-persona-scope">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-muted-foreground">作用范围</div>
          <AiGovernanceScopeFields />
        </div>
        {ready && usable && <Badge variant="outline" size="compact" className="ai-persona-status" role="status">{stored ? groupModeLabel[stored.mode] : "沿用全局"}</Badge>}
      </div>
      <CardContent className="ai-persona-card__body">
        {!ready ? (
          <p className="ai-persona-empty">先选择 Bot 和群聊，再查看和编辑这个群的人设</p>
        ) : (
          <StateBlock loading={overridesQ.isLoading} error={!usable && overridesQ.error}>
            {usable && <>
              <PersonaPromptOptions title="应用方式" options={GROUP_PERSONA_MODES} value={draft.mode}
                disabled={save.isPending} onChange={(mode) => setDraft({ ...draft, mode })} />
              <PersonaPromptLayout fieldLabel="本群自定义内容" fieldHint="可以先写角色设定，再写说话口吻和行为偏好"
                value={draft.content} onChange={(content) => setDraft({ ...draft, content })}
                placeholder="例如：聊游戏时先回答问题，再补一句轻松的吐槽"
                disabled={save.isPending || draft.mode === "disable"} maxLength={12000}
                previewTitle="已保存设定预览" previewHint="来自 Bot 的核心人设段，不含其他提示词或未保存草稿"
                preview={previewQ.isFetching ? (
                  <p className="text-muted-foreground">正在读取已保存的设定…</p>
                ) : previewQ.isError ? (
                  <p className="text-destructive">预览暂不可用，可用页面右上角刷新后重试</p>
                ) : section?.active ? (
                  <pre>{section.content}</pre>
                ) : (
                  <p className="text-muted-foreground">{section ? "当前设定下，回复不会带上核心人设段" : "Bot 未返回核心人设段"}</p>
                )} />
              <div className="ai-persona-footer">
                <span className="text-xs text-muted-foreground" role="status">
                  {dirty ? "更改未保存" : "仅对所选群生效"}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {stored && <Button variant="outline" size="sm" icon={RotateCcw} disabled={save.isPending}
                    onClick={() => void restore()}>{save.isPending && save.variables.value == null ? "恢复中…" : "恢复继承"}</Button>}
                  {dirty && <Button variant="ghost" size="sm" disabled={save.isPending} onClick={() => clearDraft(key)}>放弃草稿</Button>}
                  {!onSaveState && <Button icon={Save} size="sm" disabled={!canSave || save.isPending} onClick={submit}>
                    {save.isPending && save.variables.value != null ? "保存中…" : "保存群内人设"}
                  </Button>}
                </div>
              </div>
            </>}
          </StateBlock>
        )}
      </CardContent>
      {confirmDialog}
    </Card>
  );
}
