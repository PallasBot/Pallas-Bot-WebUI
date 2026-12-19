import { useId } from "react";
import "@/styles/event-timeline.css";
import PromptCharacterCount from "@/components/ai/PromptCharacterCount";
import { ArrowRight, Clipboard, Eye, EyeOff, Save } from "lucide-react";
import { Link } from "react-router-dom";
import type { PromptPreviewSection, PromptSectionOverride } from "@/api/console";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { pushConsoleToast } from "@/utils/consoleToast";

export function PromptSection({
  section,
  included,
  onToggle,
  draft,
  onDraftChange,
  onSave,
  saving,
  dynamic,
  scopeLabel,
  personaHref,
}: {
  section: PromptPreviewSection;
  included: boolean;
  onToggle: () => void;
  draft: PromptSectionOverride;
  onDraftChange: (draft: PromptSectionOverride) => void;
  onSave?: () => void;
  saving: boolean;
  dynamic: boolean;
  scopeLabel: string;
  personaHref?: string;
}) {
  const countId = useId();
  const temporary = section.id === "persona";
  const canSave = !temporary && onSave != null;
  const copy = async (content: string, label: string) => {
    try {
      if (!navigator.clipboard) throw new Error("剪贴板不可用");
      await navigator.clipboard.writeText(content);
      pushConsoleToast(`已复制${label}`, "ok");
    } catch { pushConsoleToast("复制失败，可手动选中文字", "err"); }
  };
  const currentContent = !section.active || !included || draft.mode === "disable" ? ""
    : draft.mode === "replace" ? draft.content : [section.content, draft.content].filter(Boolean).join("\n\n");
  return (
    <article className="ai-governance-prompt-section">
      <div className="ai-governance-prompt-section__body">
        <div className="ai-governance-prompt-section__editor">
          <div className="ai-governance-prompt-section__section-heading">
            <strong>{temporary ? "本轮调整策略" : "覆盖策略"}</strong>
            {section.active && (
              <Button type="button" size="sm" variant="outline" icon={included ? Eye : EyeOff}
                aria-label={included ? `从预览移除${section.title}` : `加入预览${section.title}`} onClick={onToggle}>
                {included ? "已加入预览" : "加入预览"}
              </Button>
            )}
          </div>
          <fieldset className="ai-governance-prompt-section__modes">
            <legend className="sr-only">{temporary ? "本轮调整策略" : "覆盖策略"}</legend>
            {([
              ["replace", "替换原片段", "完全使用下面的内容"],
              ["append", "追加到原片段", "保留原片段，再接上下面的内容"],
              ["disable", "不注入本段", "发送给模型时跳过这一段"],
            ] as const).map(([value, label, description]) => (
              <label key={value} className={`ai-governance-prompt-section__mode${draft.mode === value ? " is-selected" : ""}`}>
                <input type="radio" name={`${section.id}-override-mode`} value={value} checked={draft.mode === value}
                  onChange={() => onDraftChange({ ...draft, mode: value })} />
                <span><strong>{label}</strong><small>{description}</small></span>
              </label>
            ))}
          </fieldset>
          <label className="ai-governance-prompt-section__content-field">
            <strong>{temporary ? "本轮临时内容" : "覆盖内容"}</strong>
            <Textarea aria-label={`${section.title}${temporary ? "本轮内容" : "覆盖内容"}`} rows={6} value={draft.content} aria-describedby={countId}
              disabled={draft.mode === "disable"}
              placeholder={draft.mode === "append" ? "追加给模型的规则或上下文" : temporary ? "输入本轮试答使用的内容" : "输入保存后要发送给模型的本段内容"}
              onChange={(event) => onDraftChange({ ...draft, content: event.target.value })} />
            <PromptCharacterCount id={countId} value={draft.content} />
          </label>
          {!section.content && dynamic && <p className="text-xs text-muted-foreground">填写消息并刷新后可查看</p>}
          <details className="ai-governance-prompt-section__original">
            <summary>查看本轮原始片段</summary>
            <pre>{section.content || "本轮没有检索到内容"}</pre>
          </details>
          <div className="ai-governance-prompt-section__footer">
            <p className="text-xs text-muted-foreground">{temporary ? "仅用于本轮预览与试答，不保存长期人格" : `覆盖保存范围：${scopeLabel}`}</p>
            <div className="ai-governance-prompt-section__actions">
              {canSave && (
                <Button type="button" size="sm" icon={Save} disabled={saving} onClick={onSave}>
                  {saving ? "保存中…" : `保存${section.title}覆盖`}
                </Button>
              )}
              {temporary && personaHref && (
                <Button asChild size="sm" variant="outline"><Link to={personaHref}>前往群聊人格 <ArrowRight aria-hidden /></Link></Button>
              )}
              {temporary && <Button type="button" size="sm" variant="outline" icon={Clipboard} disabled={!currentContent} onClick={() => void copy(currentContent, "本轮内容")}>复制本轮内容</Button>}
              <Button type="button" size="sm" variant="ghost" icon={Clipboard} onClick={() => void copy(section.content, "原片段")}>复制原片段</Button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

export function PipelineStageNav({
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
    <nav className="ai-governance-workbench__stage-nav" aria-label="回复流水线阶段">
      <div className="ai-governance-workbench__stages-heading">
        <span>回复阶段</span>
        <span className="text-xs text-muted-foreground">固定注入</span>
      </div>
      <ol className="ai-governance-workbench__stage-list event-timeline">
        {sections.map((section, index) => {
          const selected = section.id === activeSectionId;
          const draft = drafts[section.id];
          const injected = draft?.mode !== "disable" && section.active && included.has(section.id);
          const status = draft?.mode === "disable" ? "本轮禁用" : !section.active ? "本轮未注入" : injected ? "已注入" : "本地已移除";
          return (
            <li key={section.id} data-tone={selected ? "info" : injected ? "success" : "neutral"}>
              <button type="button" className={`ai-governance-workbench__stage${selected ? " is-active" : ""}`}
                aria-current={selected ? "true" : undefined} aria-label={`切换到${section.title}`} onClick={() => onSelect(section.id)}>
                <span className="ai-governance-workbench__stage-index">{String(index + 1).padStart(2, "0")}</span>
                <strong>{section.title}</strong>
                <span className="event-tag">{status}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
