import { queryKeys } from "@/api/queryKeys";
import { useId, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bot } from "lucide-react";
import type { PluginConfigField } from "@/api/console";
import { fetchInstances } from "@/api/fullConsole";
import BotAccountCombobox from "@/components/BotAccountCombobox";
import ConsoleSwitch from "@/components/ConsoleSwitch";
import StringMapField, { tryParseStringMap } from "@/components/config/StringMapField";
import PersonaOutputFirewallField from "@/components/config/PersonaOutputFirewallField";
import TagsInput from "@/components/config/TagsInput";
import { ChromeOptionLabel } from "@/components/ChromeField";
import { ChipSelectGroup } from "@/components/ui/chip-select-group";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import PasswordInput from "@/components/ui/password-input";
import { NativeTextarea } from "@/components/ui/textarea";
import { useBotFavorites } from "@/hooks/useBotFavorites";
import { cn } from "@/lib/utils";
import { botSelectDropdownLabel } from "@/utils/botDisplay";
import {
  binaryEnumIsOn,
  binaryEnumOffChoice,
  binaryEnumOnChoice,
  binaryEnumSwitchLabel,
  boolChoiceLabel,
  enumChoiceLabel,
  fieldDisplayTitle,
  isBinaryBoolEnum,
  isChoiceChipEnum,
} from "@/utils/configFieldDisplay";
import {
  idTagsFromJsonText,
  idTagsToJsonText,
  isBotIdField,
  isChipListField,
  isIdListField,
  tagsFromJsonText,
  tagsToJsonText,
} from "@/utils/pluginConfigFieldModel";

const BOT_ID_ANY = "__bot_id_any__";

function fieldChoices(field: PluginConfigField): string[] {
  if (field.choices?.length) return field.choices;
  return (field.options || []).map((o) => (typeof o === "string" ? o : o.value));
}

export default function ConfigFieldRenderer({
  field,
  modelValue,
  onValueChange,
  id,
  labelId,
  ariaDescribedBy,
  showLabel = true,
  showMeta = true,
  showDescription = true,
  inputMaxWidth = "520px",
}: {
  field: PluginConfigField;
  modelValue: string;
  onValueChange: (value: string) => void;
  id?: string;
  labelId?: string;
  ariaDescribedBy?: string;
  showLabel?: boolean;
  showMeta?: boolean;
  showDescription?: boolean;
  inputMaxWidth?: string;
}) {
  const generatedId = useId();
  const controlId = id ?? `config-field-${generatedId}`;
  const fieldLabelId = labelId ?? `${controlId}-label`;
  const visibleDescription = showDescription && field.description?.trim() ? field.description : undefined;
  const descriptionId = visibleDescription ? `${controlId}-description` : undefined;
  const describedByIds = new Set(ariaDescribedBy?.trim().split(/\s+/).filter(Boolean) ?? []);
  if (descriptionId) describedByIds.add(descriptionId);
  const describedBy = [...describedByIds].join(" ") || undefined;
  const choices = fieldChoices(field);
  const fieldWithChoices = { ...field, choices };
  const usesBotId = isBotIdField(field);
  const usesBoolSwitch = field.kind === "bool" || isBinaryBoolEnum(fieldWithChoices);
  const usesEnumSelect = field.kind === "enum" && choices.length > 0 && !isBinaryBoolEnum(fieldWithChoices);
  const usesChoiceChips = usesEnumSelect && isChoiceChipEnum(field);
  const usesNumberInput =
    !usesBotId && (field.kind === "int" || field.kind === "float" || field.kind === "number");
  const usesSecretInput = field.kind === "string" && Boolean(field.secret);
  const usesMultiline = field.kind === "string" && Boolean(field.multiline);
  const usesTags = isChipListField(field);
  const usesIdTags = isIdListField(field);
  const usesStringMap = field.kind === "json" && tryParseStringMap(modelValue) != null;
  const usesPersonaOutputFirewall = field.name === "llm_persona_output_firewall";
  const usesWeights = field.kind === "json" && field.name === "answer_threshold_weights";
  const usesStructuredJsonForm = usesPersonaOutputFirewall || usesWeights;

  const { favorites } = useBotFavorites();
  const instQ = useQuery({
    queryKey: queryKeys.instances,
    queryFn: () => fetchInstances(),
    enabled: usesBotId,
    staleTime: 30_000,
  });

  const botOptions = useMemo(() => {
    const data = instQ.data;
    const seen = new Set<string>();
    const out: Array<{ id: string; nickname: string }> = [];
    if (data) {
      for (const b of data.nonebot_bots ?? []) {
        const id = String(b.self_id || "").trim();
        if (!id || seen.has(id)) continue;
        seen.add(id);
        out.push({ id, nickname: data.bot_profiles?.[id]?.nickname?.trim() || "" });
      }
      for (const cfg of data.db_bot_configs ?? []) {
        const id = String(cfg.account ?? "").trim();
        if (!id || seen.has(id)) continue;
        seen.add(id);
        out.push({ id, nickname: data.bot_profiles?.[id]?.nickname?.trim() || "" });
      }
    }
    const cur = Number(modelValue) > 0 ? String(Math.floor(Number(modelValue))) : "";
    if (cur && !seen.has(cur)) {
      out.push({ id: cur, nickname: data?.bot_profiles?.[cur]?.nickname?.trim() || "" });
    }
    return out;
  }, [instQ.data, modelValue]);

  const botSelected = botOptions.find((b) => b.id === String(Math.floor(Number(modelValue) || 0)));

  const boolOn =
    field.kind === "bool" ? modelValue === "true" : binaryEnumIsOn(fieldWithChoices, modelValue);
  const boolLabel =
    field.kind === "bool"
      ? boolChoiceLabel(modelValue)
      : binaryEnumSwitchLabel(fieldWithChoices, modelValue);

  function onBoolChange(checked: boolean) {
    if (field.kind === "bool") {
      onValueChange(checked ? "true" : "false");
      return;
    }
    onValueChange(
      checked ? binaryEnumOnChoice(fieldWithChoices) : binaryEnumOffChoice(fieldWithChoices),
    );
  }

  const tags = usesTags
    ? usesIdTags
      ? idTagsFromJsonText(modelValue)
      : tagsFromJsonText(modelValue)
    : [];

  const enumKnown = choices.includes(modelValue);
  const enumOptions: ComboboxOption[] = [];
  if (usesEnumSelect) {
    if (!enumKnown && modelValue) {
      enumOptions.push({
        value: modelValue,
        label: enumChoiceLabel(modelValue, fieldWithChoices),
        keywords: `${modelValue} ${enumChoiceLabel(modelValue, fieldWithChoices)}`,
      });
    }
    for (const opt of choices) {
      const label = enumChoiceLabel(opt, fieldWithChoices);
      enumOptions.push({
        value: opt,
        label,
        keywords: `${opt} ${label}`,
      });
    }
  }

  return (
    <div
      className={cn("config-field-renderer form-field", usesBoolSwitch && "config-field-renderer--bool")}
      data-config-field={field.name}
      role={usesStringMap || usesPersonaOutputFirewall ? "group" : undefined}
      aria-labelledby={usesStringMap || usesPersonaOutputFirewall ? fieldLabelId : undefined}
      aria-describedby={usesStringMap || usesPersonaOutputFirewall ? describedBy : undefined}
    >
      {usesBoolSwitch && showLabel ? (
        <div className="config-field-renderer__bool-head">
          <label id={fieldLabelId} htmlFor={controlId} className="config-field-renderer__title form-field__label form-field__label--title">
            {fieldDisplayTitle(field)}
          </label>
          <ConsoleSwitch
            id={controlId}
            checked={boolOn}
            label={boolLabel}
            ariaLabel={fieldDisplayTitle(field)}
            ariaDescribedBy={describedBy}
            onCheckedChange={onBoolChange}
          />
        </div>
      ) : null}
      {usesBoolSwitch && !showLabel ? (
        <div className="config-field-renderer__bool-only">
          <ConsoleSwitch
            id={controlId}
            checked={boolOn}
            label={boolLabel}
            ariaLabel={fieldDisplayTitle(field)}
            ariaDescribedBy={describedBy}
            onCheckedChange={onBoolChange}
          />
        </div>
      ) : null}
      {!usesBoolSwitch && showLabel ? (
        usesStringMap || usesPersonaOutputFirewall ? (
          <div id={fieldLabelId} className="form-field__label form-field__label--title config-field-renderer__title">
            {fieldDisplayTitle(field)}
          </div>
        ) : (
          <label id={fieldLabelId} htmlFor={controlId} className="form-field__label form-field__label--title config-field-renderer__title">
            {fieldDisplayTitle(field)}
          </label>
        )
      ) : null}

      {visibleDescription ? (
        <div id={descriptionId} className="muted common-config-field-desc config-field-renderer__desc">{visibleDescription}</div>
      ) : null}
      {showMeta ? (
        <div className="muted config-field-renderer__meta">
          配置键: <code>{field.env_key || field.name}</code>
          {" · "}默认：{JSON.stringify(field.default)}
        </div>
      ) : null}

      {usesBotId ? (
        <div className="form-field__control w-full" style={{ maxWidth: inputMaxWidth }}>
          <BotAccountCombobox
            id={controlId}
            value={Number(modelValue) > 0 ? String(Math.floor(Number(modelValue))) : BOT_ID_ANY}
            onValueChange={(v) => {
              if (v === BOT_ID_ANY) {
                onValueChange("0");
                return;
              }
              const n = Math.max(0, Math.floor(Number(v) || 0));
              onValueChange(String(n));
            }}
            bots={botOptions}
            favorites={favorites}
            leadingOption={{
              value: BOT_ID_ANY,
              label: <ChromeOptionLabel icon={Bot}>由在线机器人处理</ChromeOptionLabel>,
              keywords: "任选在线 全部 0",
            }}
            placeholder="由在线机器人处理"
            ariaLabel={fieldDisplayTitle(field)}
            ariaDescribedBy={describedBy}
            title={
              botSelected
                ? botSelectDropdownLabel(botSelected.nickname, botSelected.id)
                : Number(modelValue) > 0
                  ? String(Math.floor(Number(modelValue)))
                  : undefined
            }
            triggerClassName="h-9 w-full min-w-0"
          />
        </div>
      ) : null}

      {usesChoiceChips ? (
        <div className="form-field__control w-full" style={{ maxWidth: inputMaxWidth }}>
          <ChipSelectGroup
            ariaLabelledBy={labelId}
            ariaDescribedBy={describedBy}
            options={choices.map((choice) => ({
              value: choice,
              label: enumChoiceLabel(choice, fieldWithChoices),
            }))}
            value={modelValue ? [modelValue] : []}
            mode="single"
            onValueChange={(next) => onValueChange(next[0] ?? "")}
          />
        </div>
      ) : null}

      {usesEnumSelect && !usesChoiceChips ? (
        <div className="form-field__control w-full" style={{ maxWidth: inputMaxWidth }}>
          <Combobox
            id={controlId}
            value={modelValue}
            onValueChange={onValueChange}
            options={enumOptions}
            placeholder="请选择"
            searchPlaceholder="搜索选项…"
            emptyText="无匹配选项"
            searchCount={choices.length}
            ariaLabel={fieldDisplayTitle(field)}
            ariaDescribedBy={describedBy}
            triggerClassName="w-full"
          />
        </div>
      ) : null}

      {usesWeights ? (
        <Input id={controlId} aria-describedby={describedBy} placeholder="7, 23, 70"
          value={modelValue.replace(/^\[|\]$/g, "").replace(/\n\s*/g, "")}
          onChange={e => onValueChange(`[${e.target.value.replaceAll("，", ",")}]`)} />
      ) : null}

      {usesTags ? (
        <TagsInput
          id={controlId}
          ariaLabel={fieldDisplayTitle(field)}
          ariaDescribedBy={describedBy}
          variant="embedded"
          value={tags}
          onChange={(next) =>
            onValueChange(usesIdTags ? idTagsToJsonText(next) : tagsToJsonText(next))
          }
          placeholder={usesIdTags ? "输入号码后回车添加…" : "输入内容后按回车添加…"}
          inputMode={usesIdTags ? "numeric" : undefined}
          acceptPattern={usesIdTags ? /^\d+$/ : undefined}
        />
      ) : null}

      {usesPersonaOutputFirewall ? (
        <PersonaOutputFirewallField value={modelValue} onValueChange={onValueChange} />
      ) : null}

      {usesStringMap && !usesStructuredJsonForm ? (
        <StringMapField
          value={modelValue}
          onValueChange={onValueChange}
          maxWidth="100%"
          speakerPlaceholder="Speaker id"
          aliasPlaceholder="输入别名后回车…"
        />
      ) : null}

      {!usesBoolSwitch &&
      !usesBotId &&
      !usesEnumSelect &&
      !usesTags &&
      field.kind === "json" &&
      !usesStringMap &&
      !usesStructuredJsonForm ? (
        <NativeTextarea
          id={controlId}
          name={`config-${field.name}`}
          autoComplete="off"
          aria-describedby={describedBy}
          className="textarea inp form-field__control config-field-renderer__textarea"
          rows={6}
          value={modelValue}
          spellCheck={false}
          onChange={(e) => onValueChange(e.target.value)}
          style={{ maxWidth: inputMaxWidth }}
        />
      ) : null}

      {usesSecretInput ? (
        <PasswordInput
          id={controlId}
          name={`config-${field.name}`}
          spellCheck={false}
          autoCapitalize="off"
          aria-describedby={describedBy}
          className="form-field__control"
          variant="config"
          fieldLabel="内容"
          autoComplete="new-password"
          value={modelValue}
          onChange={(e) => onValueChange(e.target.value)}
        />
      ) : null}

      {usesNumberInput && field.ui_widget === "percent" ? (
        <div className="flex min-w-0 items-center gap-2">
          <Input id={controlId} aria-describedby={describedBy} type="number" inputMode="decimal" min={0} max={100}
            step="any" value={modelValue} onChange={e => onValueChange(e.target.value)} />
          <span>%</span>
        </div>
      ) : usesNumberInput ? (
        <input
          id={controlId}
          name={`config-${field.name}`}
          autoComplete="off"
          aria-describedby={describedBy}
          className="inp form-field__control"
          type="number"
          value={modelValue}
          min={field.min_value}
          max={field.max_value}
          step={field.kind === "float" ? "any" : 1}
          onChange={(e) => onValueChange(e.target.value)}
          style={{ maxWidth: inputMaxWidth }}
        />
      ) : null}

      {usesMultiline ? (
        <NativeTextarea
          id={controlId}
          name={`config-${field.name}`}
          autoComplete="off"
          aria-describedby={describedBy}
          className="textarea form-field__control config-field-renderer__textarea"
          rows={4}
          value={modelValue}
          onChange={(e) => onValueChange(e.target.value)}
          style={{ maxWidth: inputMaxWidth }}
        />
      ) : null}

      {!usesBoolSwitch &&
      !usesBotId &&
      !usesEnumSelect &&
      !usesTags &&
      field.kind !== "json" &&
      !usesSecretInput &&
      !usesNumberInput &&
      !usesMultiline ? (
        <Input
          id={controlId}
          name={`config-${field.name}`}
          aria-describedby={describedBy}
          className="form-field__control"
          type="text"
          value={modelValue}
          onChange={(e) => onValueChange(e.target.value)}
        />
      ) : null}
    </div>
  );
}
