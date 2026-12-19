import { useId, useState, type ReactNode } from "react";
import ConfigSectionHeading from "@/components/config/ConfigSectionHeading";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import PromptCharacterCount from "@/components/ai/PromptCharacterCount";
import { Textarea } from "@/components/ui/textarea";

export function PersonaPromptOptions<T extends string>({
  title, options, value, disabled, onChange,
}: {
  title: string;
  options: readonly { value: T; label: string; description: string }[];
  value: T;
  disabled: boolean;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="ai-persona-options">
      <legend className="text-sm font-semibold">{title}</legend>
      <div className="ai-persona-options__row">
        {options.map((option) => (
          <label className="ai-persona-option" key={option.value}>
            <input name={name} type="radio" checked={value === option.value} disabled={disabled}
              onChange={() => onChange(option.value)} />
            <span className="text-sm font-medium">{option.label}</span>
            <span className="ai-persona-option__description text-xs text-muted-foreground">{option.description}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function PersonaPromptLayout({
  fieldLabel, fieldHint, value, onChange, disabled, placeholder, maxLength,
  previewTitle, previewHint, preview,
}: {
  fieldLabel: string;
  fieldHint: string;
  value: string;
  onChange: (text: string) => void;
  disabled: boolean;
  placeholder: string;
  maxLength?: number;
  previewTitle: string;
  previewHint: string;
  preview: ReactNode;
}) {
  const id = useId();
  const [showPreview, setShowPreview] = useState(false);

  return (
    <div className="min-w-0 space-y-2.5">
      <ConfigSectionHeading title="提示词编辑" />
      <div className="ai-persona-prompt-grid" data-mobile-view={showPreview ? "preview" : "editor"}>
        <div className="ai-persona-mobile-view">
          <Button size="sm" variant="ghost" icon={Eye} aria-expanded={showPreview}
            aria-controls={`${id}-preview-pane`} onClick={() => setShowPreview(!showPreview)}>
            {showPreview ? "返回编辑" : "查看预览"}
          </Button>
        </div>
        <section className="ai-persona-prompt-pane ai-persona-prompt-pane--editor">
          <div className="ai-persona-prompt-pane__header">
            <label htmlFor={id} className="text-sm font-semibold">{fieldLabel}</label>
            <p id={`${id}-hint`} className="text-xs text-muted-foreground">{fieldHint}</p>
          </div>
          <Textarea id={id} aria-describedby={`${id}-hint ${id}-count`} className="ai-persona-prompt-input"
            value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled}
            placeholder={placeholder} maxLength={maxLength} />
          <PromptCharacterCount id={`${id}-count`} value={value} />
        </section>
        <section id={`${id}-preview-pane`} className="ai-persona-prompt-pane ai-persona-prompt-pane--preview" aria-labelledby={`${id}-preview`}>
          <div className="ai-persona-prompt-pane__header">
            <h4 id={`${id}-preview`} className="flex items-center gap-2 text-sm font-semibold">
              <Eye className="size-4" aria-hidden="true" />{previewTitle}
            </h4>
            <p className="text-xs text-muted-foreground">{previewHint}</p>
          </div>
          <div className="ai-persona-prompt-display">{preview}</div>
        </section>
      </div>
    </div>
  );
}
