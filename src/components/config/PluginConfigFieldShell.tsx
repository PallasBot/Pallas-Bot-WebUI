import { useId } from "react";
import type { LucideIcon } from "lucide-react";
import { Braces, Hash, List, TextCursorInput, ToggleLeft } from "lucide-react";
import type { PluginConfigField } from "@/api/console";
import ConfigFieldRenderer from "@/components/config/ConfigFieldRenderer";
import UiField from "@/components/ui/UiField";
import ConfigHelpTrigger from "@/components/config/ConfigHelpTrigger";
import { cn } from "@/lib/utils";
import { fieldModel, resolveConfigFieldLayout } from "@/utils/pluginConfigFieldModel";
import RepeaterGroups from "./RepeaterGroups";
import { fieldDisplayTitle, fieldHelpDefaultValue, isChoiceChipEnum } from "@/utils/configFieldDisplay";
import { tryParseStringMap } from "@/components/config/StringMapField";

function fieldKindIcon(kind: string): LucideIcon {
  if (kind === "bool") return ToggleLeft;
  if (kind === "enum") return List;
  if (kind === "int" || kind === "float" || kind === "number") return Hash;
  if (kind === "json") return Braces;
  return TextCursorInput;
}

export const VALUE_SOURCE_LABELS: Record<string, string> = {
  webui: "WebUI 已保存（webui.json）",
  pallas_toml: "config/pallas.toml",
  legacy_env: "遗留 .env",
  process_env: "进程环境变量",
  default: "默认值",
};

function FieldHelpBody({ field, title }: { field: PluginConfigField; title: string }) {
  const desc = field.description?.trim();
  const source = field.value_source ? VALUE_SOURCE_LABELS[field.value_source] ?? field.value_source : "";
  return (
    <>
      <div className="plugin-config-field-popover__section">
        <div className="plugin-config-field-popover__eyebrow">配置说明</div>
        <h4 className="plugin-config-field-popover__title">{title}</h4>
        {desc ? (
          <p className="plugin-config-field-popover__desc">{desc}</p>
        ) : (
          <p className="plugin-config-field-popover__desc plugin-config-field-popover__desc--muted">
            插件未提供文字说明
          </p>
        )}
      </div>
      <dl className="plugin-config-field-popover__meta">
        {field.can_inherit != null && !field.secret && (
          <div><dt>当前配置值</dt><dd><code>{fieldHelpDefaultValue({ ...field, default: field.current })}</code></dd></div>
        )}
        <div>
          <dt>默认值</dt>
          <dd>
            <code>{fieldHelpDefaultValue(field)}</code>
          </dd>
        </div>
        <div>
          <dt>环境变量名</dt>
          <dd>
            <code>{field.env_key || "—"}</code>
          </dd>
        </div>
        {source ? (
          <div>
            <dt>当前来源</dt>
            <dd>{source}</dd>
          </div>
        ) : null}
      </dl>
      {field.impact ? (
        <div className="plugin-config-field-popover__section">
          <div className="plugin-config-field-popover__eyebrow">影响范围</div>
          <p className="plugin-config-field-popover__desc">{field.impact}</p>
        </div>
      ) : null}
    </>
  );
}

function InheritPreview({ field }: { field: PluginConfigField }) {
  const preview = field.inherit_preview;
  if (!preview || field.secret || !field.can_inherit) return null;
  const source = VALUE_SOURCE_LABELS[preview.source] ?? preview.source;
  if (preview.invalid) return <p role="alert" className="text-xs text-destructive">{source} 格式无效，先修正下层配置</p>;
  let text = fieldHelpDefaultValue({ ...field, default: preview.value });
  if (preview.redacted) text = "已隐藏";
  else if (typeof preview.value === "boolean") text = preview.value ? "开启" : "关闭";
  else if (preview.value === "") text = "空字符串";
  else if (field.ui_widget === "repeater_groups" && preview.value && typeof preview.value === "object") {
    text = `${Object.keys(preview.value).length} 个群单独设置`;
  }
  return <p className="break-all text-xs text-muted-foreground">取消后：{text} · {source}</p>;
}

export default function PluginConfigFieldShell({
  field,
  modelValue,
  onValueChange,
  disabled = false,
  disabledReason,
  notice,
  className,
  fields, values, inheriting, onInherit,
}: {
  fields?: PluginConfigField[];
  values?: Record<string, string>;
  inheriting?: boolean;
  onInherit?: (enabled: boolean) => void;
  field: PluginConfigField;
  modelValue: string;
  onValueChange: (value: string) => void;
  disabled?: boolean;
  disabledReason?: string;
  notice?: string;
  className?: string;
}) {
  const layout = resolveConfigFieldLayout(field);
  const title = fieldDisplayTitle(field);
  const hasDesc = Boolean(field.description?.trim());
  const fieldId = useId();
  const labelId = `${fieldId}-label`;
  const descriptionId = hasDesc ? `${fieldId}-description` : undefined;
  const reasonId = disabledReason ? `${fieldId}-reason` : undefined;
  const noticeId = notice ? `${fieldId}-notice` : undefined;
  const usesCompositeControl =
    field.ui_widget === "repeater_groups" ||
    field.name === "llm_persona_output_firewall" ||
    isChoiceChipEnum(field) ||
    (field.kind === "json" && tryParseStringMap(modelValue) != null);
  const Icon = fieldKindIcon(field.kind);

  return (
    <UiField
      className={cn("plugin-config-form-item", `plugin-config-form-item--${layout}`, className)}
      label={title}
      labelId={labelId}
      htmlFor={usesCompositeControl ? undefined : fieldId}
      required={Boolean(field.required)}
      secret={Boolean(field.secret)}
      labelStart={
        <span className="plugin-config-form-item__label-icon" aria-hidden="true">
          <Icon className="plugin-config-form-item__label-icon-svg" />
        </span>
      }
      labelEnd={
        <ConfigHelpTrigger
          title={title}
          hasDescription={hasDesc}
          dialogDescription="查看说明、来源、影响范围与默认值"
        >
          <FieldHelpBody field={field} title={title} />
        </ConfigHelpTrigger>
      }
    >
      <fieldset disabled={disabled || inheriting} aria-labelledby={field.ui_widget === "repeater_groups" ? labelId : undefined}
        className={cn("m-0 min-w-0 border-0 p-0", (disabled || inheriting) && "opacity-50")}>
        {field.ui_widget === "repeater_groups" && fields && values
          ? <RepeaterGroups fields={fields} values={values} raw={modelValue} onChange={onValueChange} />
          : <ConfigFieldRenderer
          field={field}
          modelValue={modelValue}
          onValueChange={disabled ? () => undefined : onValueChange}
          id={usesCompositeControl ? undefined : fieldId}
          labelId={usesCompositeControl ? labelId : undefined}
          ariaDescribedBy={[descriptionId, reasonId, noticeId].filter(Boolean).join(" ") || undefined}
          showLabel={false}
          showMeta={false}
          showDescription={false}
          inputMaxWidth="100%"
        />}
      </fieldset>
      {onInherit && field.can_inherit != null && !field.secret && <div className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
        <button type="button" className="min-h-7 hover:underline disabled:opacity-50"
          disabled={!inheriting && modelValue === fieldModel({ ...field, current: field.default })}
          onClick={() => onValueChange(fieldModel({ ...field, current: field.default }))}>恢复默认值</button>
        {field.can_inherit && <button type="button" disabled={!inheriting && field.inherit_preview?.invalid}
          className="min-h-7 text-primary hover:underline disabled:opacity-50"
          onClick={() => onInherit(!inheriting)}>{inheriting ? "撤销取消覆盖" : "取消 WebUI 覆盖"}</button>}
        {inheriting && <span>保存时重新读取并校验下层配置</span>}
      </div>}
      {onInherit && <InheritPreview field={field} />}
      {field.restart_required && <p className="text-xs text-muted-foreground">保存后需重启 Bot</p>}
      {disabledReason ? <p id={reasonId} className="text-xs text-muted-foreground">{disabledReason}</p> : null}
      {notice ? <p id={noticeId} className="text-xs leading-relaxed text-muted-foreground">{notice}</p> : null}
      {hasDesc ? <span id={descriptionId} className="sr-only">{field.description}</span> : null}
    </UiField>
  );
}
