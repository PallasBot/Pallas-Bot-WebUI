import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, ListOrdered, EyeOff, Play, RotateCcw } from "lucide-react";
import { PromptSection, PipelineStageNav } from "./PromptPipelineSections";
import {
  fetchLlmPromptOverrides,
  fetchLlmPromptPreview,
  saveLlmPromptOverrides,
  tryLlmPrompt,
  type PromptPreviewData,
  type PromptPreviewSection,
  type PromptSectionOverride,
} from "@/api/console";
import { axiosErrorDetail } from "@/api/http";
import CopyIconButton from "@/components/CopyIconButton";
import StateBlock from "@/components/StateBlock";
import { useDraftProtection } from "@/components/DraftProtection";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { pushConsoleToast } from "@/utils/consoleToast";
import { useAiGovernanceScope } from "@/components/ai/AiGovernanceScope";

import PromptTrialResult from "./PromptTrialResult";

const MAX_MESSAGE_LENGTH = 4000;
const FIXED_SECTION_IDS = new Set(["injection_guard", "persona", "identity", "reply_shape", "turn_policy"]);
type PipelinePanelId = "pipeline" | "assembled";

function sectionPrompt(
  sections: PromptPreviewSection[],
  included: Set<string>,
  drafts: Record<string, PromptSectionOverride>,
): string {
  return sections
    .filter((section) => section.active && included.has(section.id))
    .map((section) => {
      const draft = drafts[section.id];
      if (!draft || draft.mode === "replace") return draft?.content ?? section.content;
      if (draft.mode === "disable") return "";
      return [section.content, draft.content].filter(Boolean).join("\n\n");
    })
    .filter(Boolean)
    .join("\n\n");
}

export default function GovernancePipelineTab() {
  const { scope } = useAiGovernanceScope();
  const botReady = scope != null;
  const groupReady = scope?.groupId != null;
  const [userId, setUserId] = useState("");
  const [queryText, setQueryText] = useState("");
  const [preview, setPreview] = useState<PromptPreviewData | null>(null);
  const [previewInputs, setPreviewInputs] = useState<{ message: string; userId: number } | null>(null);
  const dirtySections = useRef(new Set<string>());
  const [dirty, setDirty] = useState(false);
  useDraftProtection(dirty, ({ currentLocation, nextLocation }) => {
    const current = new URLSearchParams(currentLocation.search);
    const next = new URLSearchParams(nextLocation.search);
    return currentLocation.pathname !== nextLocation.pathname || current.get("bot") !== next.get("bot") || current.get("group") !== next.get("group");
  });
  const parsedUserId = Number(userId.trim());
  const hasUserId = /^\d+$/.test(userId.trim()) && Number.isSafeInteger(parsedUserId) && parsedUserId > 0;
  const normalizedUserId = hasUserId ? parsedUserId : 0;
  const message = queryText.trim();
  const messageLength = [...message].length;
  const messageTooLong = messageLength > MAX_MESSAGE_LENGTH;
  const previewNeedsRefresh = previewInputs != null
    && (previewInputs.message !== message || previewInputs.userId !== normalizedUserId);
  const [included, setIncluded] = useState<Set<string>>(new Set());
  const [drafts, setDrafts] = useState<Record<string, PromptSectionOverride>>({});
  const [activeSectionId, setActiveSectionId] = useState("persona");
  const [activePanel, setActivePanel] = useState<PipelinePanelId>("pipeline");
  const queryClient = useQueryClient();
  const overridesQ = useQuery({
    queryKey: ["prompt-overrides", scope?.botId, scope?.groupId],
    queryFn: () => fetchLlmPromptOverrides({ botId: scope!.botId, groupId: scope!.groupId! }),
    enabled: groupReady,
  });
  const staticPreviewQ = useQuery({
    queryKey: ["prompt-preview", scope?.botId, scope?.groupId, "static"],
    queryFn: () => fetchLlmPromptPreview({ botId: scope!.botId, groupId: scope!.groupId!, userId: 0, queryText: "" }),
    enabled: groupReady,
  });
  const displayPreview = preview ?? staticPreviewQ.data ?? null;
  const staticIncluded = useRef(false);
  useEffect(() => {
    if (preview || !staticPreviewQ.data) return;
    if (!staticIncluded.current) {
      setIncluded(new Set(staticPreviewQ.data.sections.filter((section) => section.active).map((section) => section.id)));
      staticIncluded.current = true;
    }
    if (!staticPreviewQ.data.sections.some((section) => section.id === activeSectionId && FIXED_SECTION_IDS.has(section.id))) {
      setActiveSectionId(staticPreviewQ.data.sections.find((section) => FIXED_SECTION_IDS.has(section.id))?.id ?? "persona");
    }
    const sections = staticPreviewQ.data.sections;
    setDrafts((current) => ({ ...Object.fromEntries(Object.entries(current).filter(([id]) => dirtySections.current.has(id))),
      ...Object.fromEntries(sections.map((section) => [
        section.id,
        (dirtySections.current.has(section.id) ? current[section.id] : undefined)
          ?? overridesQ.data?.[section.id] ?? { mode: "replace", content: section.content },
      ])),
    }));
  }, [overridesQ.data, preview, staticPreviewQ.data]);
  const previewMut = useMutation({
    mutationFn: ({ message, userId }: { message: string; userId: number }) => {
      if (!scope || scope.groupId == null) throw new Error("请先选择群号");
      if (!message) throw new Error("请输入一条模拟消息");
      return fetchLlmPromptPreview({ botId: scope.botId, groupId: scope.groupId, userId, queryText: message });
    },
    onSuccess: (data, inputs) => {
      setPreview(data);
      setPreviewInputs(inputs);
       setIncluded(new Set(data.sections.filter((section) => section.active).map((section) => section.id)));
       if (!data.sections.some((section) => section.id === activeSectionId && FIXED_SECTION_IDS.has(section.id))) {
         setActiveSectionId(data.sections.find((section) => FIXED_SECTION_IDS.has(section.id))?.id ?? "persona");
       }
      setDrafts((current) => ({
        ...current,
        ...Object.fromEntries(data.sections.map((section) => [
          section.id,
          (dirtySections.current.has(section.id) ? current[section.id] : undefined)
            ?? overridesQ.data?.[section.id] ?? { mode: "replace", content: section.content },
        ])),
      }));
    },
    onError: (error) => pushConsoleToast(axiosErrorDetail(error) || (error instanceof Error ? error.message : "预览失败"), "err"),
  });
  const overrideMut = useMutation({
    mutationFn: (section: { id: string; override: PromptSectionOverride }) => {
      if (!scope || scope.groupId == null) throw new Error("请先选择群号");
      if (section.id === "persona") throw new Error("人格长期配置请前往群聊人格");
      return saveLlmPromptOverrides({ botId: scope.botId, groupId: scope.groupId, sections: { [section.id]: section.override } });
    },
    onSuccess: (data, variables) => {
      queryClient.setQueryData(["prompt-overrides", scope?.botId, scope?.groupId], (current: Record<string, PromptSectionOverride> | undefined) => ({
        ...(current ?? {}),
        ...(data[variables.id] ? { [variables.id]: data[variables.id] } : { [variables.id]: variables.override }),
      }));
      setDrafts((current) => {
        if (current[variables.id] !== variables.override && dirtySections.current.has(variables.id)) return current;
        dirtySections.current.delete(variables.id);
        setDirty(dirtySections.current.size > 0);
        return { ...current, [variables.id]: data[variables.id] ?? variables.override };
      });
      pushConsoleToast("提示词覆盖已保存", "ok");
    },
    onError: (error) => pushConsoleToast(axiosErrorDetail(error) || "保存覆盖失败", "err"),
  });
  const assembledPrompt = useMemo(
    () => (displayPreview ? sectionPrompt(displayPreview.sections, included, drafts) : ""),
    [displayPreview, drafts, included],
  );
  const tryMut = useMutation({
    retry: false,
    mutationFn: ({ message, userId, prompt }: { message: string; userId: number; prompt: string; recalled: boolean }) => {
      if (!scope || scope.groupId == null) throw new Error("请先选择群号");
      return tryLlmPrompt({ botId: scope.botId, groupId: scope.groupId, userId, systemPrompt: prompt, queryText: message });
    },
  });
  const trial = tryMut.variables;
  const disabledReason = !groupReady ? "请先在上方选择群号"
    : !message ? "输入模拟消息后可刷新上下文或发起试答"
      : messageTooLong ? "模拟消息最多 4,000 个字符"
        : !hasUserId ? "试答需要填写纯数字用户 QQ"
          : previewMut.isPending ? "正在召回上下文，请稍候"
            : previewNeedsRefresh ? "消息或用户已改动，请先刷新上下文再试答"
              : !assembledPrompt ? "至少保留一个有内容的组装片段"
                : null;

  if (!botReady) return <p className="text-sm text-muted-foreground">请先选择 Bot QQ</p>;
  return (
    <div className="space-y-3">
      <Card className="ai-governance-preview-card">
        <CardHeader>
          <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <CardTitle>本轮 Prompt 组装</CardTitle>
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <span aria-hidden="true" className={`size-1.5 rounded-full ${previewInputs && !previewNeedsRefresh ? "bg-emerald-500" : "bg-muted-foreground/55"}`} />
              {!groupReady ? "请先在上方选择群号" : previewNeedsRefresh ? "消息有变，待重新召回" : previewInputs ? "已按消息召回" : "固定片段预览"}
            </span>
          </div>
          <CardDescription>输入模拟消息，召回上下文后预览试答</CardDescription>
        </CardHeader>
        <CardContent className="ai-governance-preview-strip__controls">
          <label className="ai-governance-preview-strip__field ai-governance-preview-strip__field--user">
            <span>用户 QQ <small className="text-muted-foreground">（试答必填）</small></span>
            <Input aria-label="用户 QQ" inputMode="numeric" autoComplete="off" placeholder="输入 QQ 号" value={userId} onChange={(event) => setUserId(event.target.value)} disabled={!groupReady} aria-invalid={userId.trim() ? !hasUserId : undefined} />
          </label>
          <label className="ai-governance-preview-strip__field ai-governance-preview-strip__field--message">
            <span>模拟消息</span>
            <Textarea aria-label="模拟消息" rows={1} className="ai-governance-preview-strip__message resize-y" placeholder="例如：明天要不要一起打游戏？" value={queryText} onChange={(event) => setQueryText(event.target.value)} disabled={!groupReady} aria-invalid={messageTooLong || undefined} />
          </label>
          <div className="ai-governance-preview-strip__actions">
            <Button type="button" aria-label="刷新本轮上下文" variant={previewNeedsRefresh ? "default" : "outline"} icon={RotateCcw} iconBusy={previewMut.isPending} disabled={!groupReady || !message || messageTooLong || previewMut.isPending || tryMut.isPending} onClick={() => previewMut.mutate({ message, userId: normalizedUserId })}>刷新上下文</Button>
            <Button type="button" aria-label="调用模型试答" aria-describedby="ai-prompt-trial-guidance" icon={Play} iconBusy={tryMut.isPending} disabled={disabledReason != null || tryMut.isPending} onClick={() => {
              if (disabledReason != null || tryMut.isPending) return;
              tryMut.mutate({ message, userId: normalizedUserId, prompt: assembledPrompt, recalled: previewInputs != null });
            }}>{tryMut.isPending ? "试答中…" : tryMut.isError ? "重新试答" : "调用模型试答"}</Button>
            {preview && <Button type="button" variant="outline" size="icon" aria-label="返回固定片段预览" disabled={previewMut.isPending || tryMut.isPending} title="返回固定片段预览" icon={EyeOff} onClick={() => { setPreview(null); setPreviewInputs(null); staticIncluded.current = false; setIncluded(new Set()); }} />}
          </div>
          <p id="ai-prompt-trial-guidance" className="col-span-full text-xs leading-relaxed text-muted-foreground">
            {disabledReason ?? (previewInputs ? "使用已召回的上下文和当前组装内容" : "未刷新上下文时，只测试固定片段")}
            {" "}试答会调用模型并可能产生费用，不会运行工具或发送到群聊
          </p>
        </CardContent>
      </Card>
      {trial && (
        <PromptTrialResult message={trial.message} recalled={trial.recalled}
          outdated={trial.message !== message || trial.userId !== normalizedUserId || trial.prompt !== assembledPrompt || trial.recalled !== (previewInputs != null)}
          pending={tryMut.isPending} result={tryMut.data} error={tryMut.error} />
      )}
      {groupReady && !displayPreview && (staticPreviewQ.isLoading || staticPreviewQ.error) && (
        <StateBlock
          loading={staticPreviewQ.isLoading}
          error={staticPreviewQ.error}
          empty={false}
          emptyText="Prompt 预览暂时不可用"
        >
          <span />
        </StateBlock>
      )}
      {displayPreview && (() => {
        const fixedSections = displayPreview.sections.filter((section) => FIXED_SECTION_IDS.has(section.id));
        const dynamicSections = displayPreview.sections.filter(
          (section) => !FIXED_SECTION_IDS.has(section.id) && (section.active || section.content.trim()),
        );
        const activeSection = fixedSections.find((section) => section.id === activeSectionId) ?? fixedSections[0];
        const temporaryPersona = activeSection?.id === "persona";
        const personaHref = scope?.groupId != null
          ? `/ai/config/persona?panel=group&bot=${scope.botId}&group=${scope.groupId}&scene=group_chat`
          : undefined;
        return (
          <div className="ai-governance-workbench">
            <aside className="ai-governance-workbench__stages">
              <Card className="ai-governance-workbench__stages-card">
                <CardHeader className="ai-governance-workbench__stages-title"><CardTitle>治理面板</CardTitle></CardHeader>
                <CardContent className="ai-governance-workbench__nav-content">
                  <nav className="ai-governance-workbench__panel-nav" aria-label="治理面板">
                    <button
                      type="button"
                      className={`ai-governance-workbench__panel-link${activePanel === "pipeline" ? " is-active" : ""}`}
                      aria-current={activePanel === "pipeline" ? "page" : undefined}
                      onClick={() => setActivePanel("pipeline")}
                    >
                      <ListOrdered size={16} aria-hidden /><span><strong>回复流水线</strong></span>
                    </button>
                    <button
                      type="button"
                      className={`ai-governance-workbench__panel-link${activePanel === "assembled" ? " is-active" : ""}`}
                      aria-label="打开当前组装结果"
                      aria-current={activePanel === "assembled" ? "page" : undefined}
                      onClick={() => setActivePanel("assembled")}
                    >
                      <FileText size={16} aria-hidden /><span><strong>当前组装结果</strong></span>
                    </button>
                  </nav>
                  {activePanel === "pipeline" && (
                    <PipelineStageNav sections={fixedSections} activeSectionId={activeSection?.id ?? ""} drafts={drafts} included={included} onSelect={setActiveSectionId} />
                  )}
                </CardContent>
              </Card>
            </aside>
            {activePanel === "assembled" ? (
              <main className="ai-governance-workbench__assembled-panel">
                <Card className="ai-governance-prompt-result-card ai-governance-inspector">
                  <CardHeader className="ai-governance-inspector__heading">
                    <div><CardTitle>当前组装结果</CardTitle><CardDescription>此组装结果仅用于试答，不代表历史回复</CardDescription></div>
                    <CopyIconButton
                      label="复制组装结果"
                      disabled={!assembledPrompt}
                      onClick={async () => {
                        try {
                          if (!navigator.clipboard) throw new Error("剪贴板不可用");
                          await navigator.clipboard.writeText(assembledPrompt);
                          return true;
                        } catch {
                          pushConsoleToast("复制失败，可手动选中文字", "err");
                          return false;
                        }
                      }}
                    />
                  </CardHeader>
                  <CardContent><pre className="ai-governance-prompt-result">{assembledPrompt || "没有选择任何已注入片段"}</pre></CardContent>
                </Card>
              </main>
            ) : (
            <main className="ai-governance-workbench__editor">
              <Card className="ai-governance-workbench__editor-card">
                 <CardHeader className="ai-governance-workbench__editor-heading">
                 <div>
                   <p className="ai-governance-workbench__eyebrow">当前阶段 {activeSection ? String(fixedSections.indexOf(activeSection) + 1).padStart(2, "0") : ""}</p>
                    <div className="ai-governance-workbench__title-row">
                      <CardTitle>{activeSection?.title ?? "暂无固定注入"}</CardTitle>
                      {activeSection && (
                        <div className="ai-governance-workbench__title-meta">
                          <code>{activeSection.id}</code>
                          <span className="text-xs text-muted-foreground">
                            {!activeSection.active ? "本轮未召回" : included.has(activeSection.id) ? "已加入本地预览" : "已从本地预览移除"}
                          </span>
                        </div>
                      )}
                    </div>
                    <CardDescription>{temporaryPersona ? "本轮临时调整；长期配置请前往群聊人格" : "预览开关只影响本轮；覆盖保存到当前 Bot 与群"}</CardDescription>
                  </div>
                 </CardHeader>
                <CardContent className="ai-governance-workbench__editor-content">{activeSection ? (
                <PromptSection
                  section={activeSection}
                  included={included.has(activeSection.id)}
                  draft={drafts[activeSection.id] ?? { mode: "replace", content: activeSection.content }}
                  saving={overrideMut.isPending && overrideMut.variables?.id === activeSection.id}
                  onDraftChange={(draft) => {
                    dirtySections.current.add(activeSection.id);
                    setDirty(true);
                    setDrafts((current) => ({ ...current, [activeSection.id]: draft }));
                  }}
                  onSave={temporaryPersona ? undefined : () => overrideMut.mutate({ id: activeSection.id, override: drafts[activeSection.id] ?? { mode: "replace", content: activeSection.content } })}
                  personaHref={temporaryPersona ? personaHref : undefined}
                  onToggle={() => setIncluded((current) => { const next = new Set(current); if (next.has(activeSection.id)) next.delete(activeSection.id); else next.add(activeSection.id); return next; })}
                  dynamic={false}
                  scopeLabel={scope ? `Bot ${scope.botId} · 群 ${scope.groupId ?? "未选择"}` : "未选择范围"}
                />
                ) : <p className="text-sm text-muted-foreground">当前没有可编辑的固定提示词片段</p>}</CardContent>
              </Card>
              {dynamicSections.length > 0 && (
                <Card className="ai-governance-workbench__dynamic">
                  <CardHeader className="ai-governance-workbench__dynamic-heading">
                    <div><CardTitle>本轮上下文</CardTitle><CardDescription>按本轮消息召回，不属于固定阶段</CardDescription></div>
                    {previewInputs && <span className="text-xs text-muted-foreground">{previewNeedsRefresh ? "上次召回结果" : "已按消息刷新"}</span>}
                  </CardHeader>
                  <CardContent className="ai-governance-workbench__dynamic-list">
                    {dynamicSections.map((section) => (
                      <div key={section.id} className="ai-governance-workbench__dynamic-item">
                        <div><strong>{section.title}</strong><span>{section.active ? "已召回" : "未召回"}</span></div>
                        <p className="text-xs text-muted-foreground">来源：{section.source || "未记录"}</p>
                        {section.content.length > 280 ? (
                          <details className="min-w-0">
                            <summary className="cursor-pointer text-sm">展开片段（{section.content.length} 字符）</summary>
                            <pre className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{section.content}</pre>
                          </details>
                        ) : <p className="[overflow-wrap:anywhere]">{section.content || "本轮没有检索到内容"}</p>}
                        {section.content && <CopyIconButton label={`复制${section.title}`} onClick={async () => {
                          try {
                            if (!navigator.clipboard) throw new Error("剪贴板不可用");
                            await navigator.clipboard.writeText(section.content);
                            return true;
                          } catch { pushConsoleToast("复制失败，可手动选中文字", "err"); return false; }
                        }} />}
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
            </main>
            )}
          </div>
        );
      })()}
    </div>
  );
}
