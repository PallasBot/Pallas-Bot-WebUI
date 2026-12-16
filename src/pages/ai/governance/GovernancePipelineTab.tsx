import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clipboard, Eye, EyeOff, Play, RotateCcw, Save } from "lucide-react";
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
import { Badge } from "@/components/ui/badge";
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

function PromptSection({
  section,
  included,
  onToggle,
  draft,
  onDraftChange,
  onSave,
  saving,
  dynamic,
}: {
  section: PromptPreviewSection;
  included: boolean;
  onToggle: () => void;
  draft: PromptSectionOverride;
  onDraftChange: (draft: PromptSectionOverride) => void;
  onSave: () => void;
  saving: boolean;
  dynamic: boolean;
}) {
  const copy = async () => {
    await navigator.clipboard?.writeText(section.content);
    pushConsoleToast("已复制片段", "ok");
  };
  return (
    <article className="ai-governance-prompt-section">
      <div className="ai-governance-prompt-section__body">
         <div className="ai-governance-prompt-section__editor">
           <fieldset className="ai-governance-prompt-section__modes">
             <legend>
               <span>覆盖策略</span>
               {section.active && (
                 <Button type="button" size="icon" variant="ghost" aria-label={included ? `从预览移除${section.title}` : `加入预览${section.title}`} onClick={onToggle}>
                   {included ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                 </Button>
               )}
             </legend>
            {([
              ["replace", "替换原片段", "完全使用下面的内容"],
              ["append", "追加到原片段", "保留原片段，再接上下面的内容"],
              ["disable", "不注入本段", "发送给模型时跳过这一段"],
            ] as const).map(([value, label, description]) => (
              <label key={value} className={`ai-governance-prompt-section__mode${draft.mode === value ? " is-selected" : ""}`}>
                <input
                  type="radio"
                  name={`${section.id}-override-mode`}
                  value={value}
                  checked={draft.mode === value}
                  onChange={() => onDraftChange({ ...draft, mode: value })}
                />
                <span>
                  <strong>{label}</strong>
                  <small>{description}</small>
                </span>
              </label>
            ))}
          </fieldset>
          <Textarea
            aria-label={`${section.title}覆盖内容`}
            rows={6}
            value={draft.content}
            disabled={draft.mode === "disable"}
            placeholder={draft.mode === "append" ? "追加给模型的规则或上下文" : "输入保存后要发送给模型的本段内容"}
            onChange={(event) => onDraftChange({ ...draft, content: event.target.value })}
          />
          {!section.content && dynamic && (
            <p className="text-xs text-muted-foreground">需要填写本轮消息后刷新，才能召回这一段内容。</p>
          )}
          <details className="ai-governance-prompt-section__original">
            <summary>查看本轮原始片段</summary>
            <pre>{section.content || "本轮没有检索到内容。"}</pre>
          </details>
          <div className="ai-governance-prompt-section__actions">
            <Button type="button" size="sm" icon={Save} disabled={saving} onClick={onSave}>
              {saving ? "保存中…" : `保存${section.title}覆盖`}
            </Button>
            <Button type="button" size="sm" variant="ghost" icon={Clipboard} onClick={copy}>复制原片段</Button>
          </div>
        </div>
      </div>
    </article>
  );
}

function PipelineStageNav({
  sections,
  activeSectionId,
  drafts,
  included,
  onSelect,
}: {
  sections: PromptPreviewSection[];
  activeSectionId: string;
  drafts: Record<string, PromptSectionOverride>;
  included: Set<string>;
  onSelect: (sectionId: string) => void;
}) {
  return (
    <nav className="ai-governance-workbench__stages" aria-label="回复流水线阶段">
      <div className="ai-governance-workbench__stages-heading">
        <span>回复阶段</span>
        <span className="text-xs text-muted-foreground">固定注入</span>
      </div>
      <div className="ai-governance-workbench__stage-list">
        {sections.map((section, index) => {
          const selected = section.id === activeSectionId;
          const draft = drafts[section.id];
          return (
            <button
              key={section.id}
              type="button"
              className={`ai-governance-workbench__stage${selected ? " is-active" : ""}`}
              aria-current={selected ? "true" : undefined}
              aria-label={`切换到${section.title}`}
              onClick={() => onSelect(section.id)}
            >
              <span className="ai-governance-workbench__stage-index">{String(index + 1).padStart(2, "0")}</span>
              <span className="min-w-0 text-left">
                <strong>{section.title}</strong>
                <small>{draft?.mode === "disable" ? "已禁用" : !section.active ? "本轮未注入" : included.has(section.id) ? "已注入" : "本地已移除"}</small>
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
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
  useEffect(() => {
    if (preview || !staticPreviewQ.data) return;
    setIncluded(new Set(staticPreviewQ.data.sections.filter((section) => section.active).map((section) => section.id)));
    if (!staticPreviewQ.data.sections.some((section) => section.id === activeSectionId && FIXED_SECTION_IDS.has(section.id))) {
      setActiveSectionId(staticPreviewQ.data.sections.find((section) => FIXED_SECTION_IDS.has(section.id))?.id ?? "persona");
    }
    const sections = staticPreviewQ.data.sections;
    setDrafts((current) => Object.fromEntries(sections.map((section) => [
      section.id,
      (dirtySections.current.has(section.id) ? current[section.id] : undefined)
        ?? overridesQ.data?.[section.id] ?? { mode: "replace", content: section.content },
    ])));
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
  const disabledReason = !groupReady ? "请先在上方选择群号。"
    : !message ? "输入模拟消息后可刷新上下文或发起试答。"
      : messageTooLong ? "模拟消息最多 4,000 个字符。"
        : !hasUserId ? "试答需要填写纯数字用户 QQ。"
          : previewMut.isPending ? "正在召回上下文，请稍候。"
            : previewNeedsRefresh ? "消息或用户已改动，请先刷新上下文再试答。"
              : !assembledPrompt ? "至少保留一个有内容的组装片段。"
                : null;

  if (!botReady) return <p className="text-sm text-muted-foreground">请先选择 Bot QQ。</p>;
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
          <CardDescription>先输入模拟消息，可选召回上下文，再调用模型试答。</CardDescription>
        </CardHeader>
        <CardContent className="ai-governance-preview-strip__controls">
          <label className="ai-governance-preview-strip__field ai-governance-preview-strip__field--user">
            <span>用户 QQ <small className="text-muted-foreground">（试答必填）</small></span>
            <Input aria-label="用户 QQ" inputMode="numeric" autoComplete="off" placeholder="输入 QQ 号" value={userId} onChange={(event) => setUserId(event.target.value)} disabled={!groupReady} aria-invalid={userId.trim() ? !hasUserId : undefined} />
          </label>
          <label className="ai-governance-preview-strip__field ai-governance-preview-strip__field--message">
            <span>模拟消息</span>
            <Textarea aria-label="模拟消息" rows={2} className="min-h-14 resize-y" placeholder="例如：明天要不要一起打游戏？" value={queryText} onChange={(event) => setQueryText(event.target.value)} disabled={!groupReady} aria-invalid={messageTooLong || undefined} />
          </label>
          <div className="ai-governance-preview-strip__actions">
            <Button type="button" aria-label="刷新本轮上下文" variant={previewNeedsRefresh ? "default" : "outline"} icon={RotateCcw} iconBusy={previewMut.isPending} disabled={!groupReady || !message || messageTooLong || previewMut.isPending || tryMut.isPending} onClick={() => previewMut.mutate({ message, userId: normalizedUserId })}>刷新上下文</Button>
            <Button type="button" aria-label="调用模型试答" aria-describedby="ai-prompt-trial-guidance" icon={Play} iconBusy={tryMut.isPending} disabled={disabledReason != null || tryMut.isPending} onClick={() => {
              if (disabledReason != null || tryMut.isPending) return;
              tryMut.mutate({ message, userId: normalizedUserId, prompt: assembledPrompt, recalled: previewInputs != null });
            }}>{tryMut.isPending ? "试答中…" : tryMut.isError ? "重新试答" : "调用模型试答"}</Button>
            {preview && <Button type="button" variant="ghost" size="icon" aria-label="返回固定片段预览" disabled={previewMut.isPending || tryMut.isPending} title="返回固定片段预览" icon={EyeOff} onClick={() => { setPreview(null); setPreviewInputs(null); setIncluded(new Set()); }} />}
          </div>
          <p id="ai-prompt-trial-guidance" className="col-span-full text-xs leading-relaxed text-muted-foreground">
            {disabledReason ?? (previewInputs ? "使用已召回的上下文和当前组装内容。" : "未刷新上下文时，只测试固定片段。")}
            {" "}试答会调用模型并可能产生费用，不会运行工具或发送到群聊。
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
        return (
          <div className="ai-governance-workbench">
            <aside className="ai-governance-workbench__stages">
              <Card className="ai-governance-workbench__stages-card">
                <CardHeader><CardTitle>治理面板</CardTitle><CardDescription>选择要检查的回复环节</CardDescription></CardHeader>
                <CardContent>
                  <nav className="ai-governance-workbench__panel-nav" aria-label="治理面板">
                    <button
                      type="button"
                      className={`ai-governance-workbench__panel-link${activePanel === "pipeline" ? " is-active" : ""}`}
                      aria-current={activePanel === "pipeline" ? "page" : undefined}
                      onClick={() => setActivePanel("pipeline")}
                    >
                      <span><strong>回复流水线</strong><small>阶段配置与本轮上下文</small></span>
                    </button>
                    <button
                      type="button"
                      className={`ai-governance-workbench__panel-link${activePanel === "assembled" ? " is-active" : ""}`}
                      aria-label="打开当前组装结果"
                      aria-current={activePanel === "assembled" ? "page" : undefined}
                      onClick={() => setActivePanel("assembled")}
                    >
                      <span><strong>当前组装结果</strong><small>查看发送给模型的 Prompt</small></span>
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
                    <div><CardTitle>当前组装结果</CardTitle><CardDescription>移除片段只影响本地预览，不会改变实际配置。</CardDescription></div>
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
                  <CardContent><pre className="ai-governance-prompt-result">{assembledPrompt || "没有选择任何已注入片段。"}</pre></CardContent>
                </Card>
              </main>
            ) : (
            <main className="ai-governance-workbench__editor">
              <Card className="ai-governance-workbench__editor-card">
                 <CardHeader className="ai-governance-workbench__editor-heading">
                 <div>
                   <p className="ai-governance-workbench__eyebrow">当前阶段</p>
                    <div className="ai-governance-workbench__title-row">
                      <CardTitle>{activeSection?.title ?? "暂无固定注入"}</CardTitle>
                      {activeSection && (
                        <div className="ai-governance-workbench__title-meta">
                          <code>{activeSection.id}</code>
                          <Badge variant={activeSection.active && included.has(activeSection.id) ? "info" : "muted"}>
                            {!activeSection.active ? "本轮未召回" : included.has(activeSection.id) ? "已加入本地预览" : "已从本地预览移除"}
                          </Badge>
                        </div>
                      )}
                    </div>
                    <CardDescription>只编辑当前阶段，切换阶段不会丢失未保存草稿。</CardDescription>
                  </div>
                 </CardHeader>
                <CardContent>{activeSection ? (
                <PromptSection
                  section={activeSection}
                  included={included.has(activeSection.id)}
                  draft={drafts[activeSection.id] ?? { mode: "replace", content: activeSection.content }}
                  saving={overrideMut.isPending && overrideMut.variables?.id === activeSection.id}
                  onDraftChange={(draft) => {
                    dirtySections.current.add(activeSection.id);
                    setDrafts((current) => ({ ...current, [activeSection.id]: draft }));
                  }}
                  onSave={() => overrideMut.mutate({ id: activeSection.id, override: drafts[activeSection.id] ?? { mode: "replace", content: activeSection.content } })}
                  onToggle={() => setIncluded((current) => { const next = new Set(current); if (next.has(activeSection.id)) next.delete(activeSection.id); else next.add(activeSection.id); return next; })}
                  dynamic={false}
                />
                ) : <p className="text-sm text-muted-foreground">当前没有可编辑的固定提示词片段。</p>}</CardContent>
              </Card>
              {dynamicSections.length > 0 && (
                <Card className="ai-governance-workbench__dynamic">
                  <CardHeader className="ai-governance-workbench__dynamic-heading">
                    <div><CardTitle>本轮上下文</CardTitle><CardDescription>动态片段只随本轮消息召回，不占用固定阶段。</CardDescription></div>
                    {previewInputs && <Badge variant="outline">{previewNeedsRefresh ? "上次召回结果" : "已按消息刷新"}</Badge>}
                  </CardHeader>
                  <CardContent className="ai-governance-workbench__dynamic-list">
                    {dynamicSections.map((section) => (
                      <div key={section.id} className="ai-governance-workbench__dynamic-item">
                        <div><strong>{section.title}</strong><span>{section.active ? "已召回" : "未召回"}</span></div>
                        <p>{section.content || "本轮没有检索到内容。"}</p>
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
