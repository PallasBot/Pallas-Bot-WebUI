import { useId } from "react";
import type { PluginConfigField } from "@/api/console";
import ConsoleSwitch from "@/components/ConsoleSwitch";
import {
  binaryEnumIsOn,
  binaryEnumOffChoice,
  binaryEnumOnChoice,
  fieldDisplayTitle,
  isBinaryBoolEnum,
} from "@/utils/configFieldDisplay";

export function isSwitchField(field: PluginConfigField): boolean {
  return field.kind === "bool" || (field.kind === "enum" && isBinaryBoolEnum(field));
}

function switchChecked(field: PluginConfigField, value: string): boolean {
  if (field.kind === "bool") {
    const text = value.trim().toLowerCase();
    return text === "true" || text === "1" || text === "yes" || text === "on";
  }
  return isBinaryBoolEnum(field) ? binaryEnumIsOn(field, value) : false;
}

function nextSwitchValue(field: PluginConfigField, checked: boolean): string {
  if (field.kind === "bool") return checked ? "true" : "false";
  return checked ? binaryEnumOnChoice(field) : binaryEnumOffChoice(field);
}

function compactDescription(description: string | undefined): string {
  const text = String(description || "").trim();
  if (!text) return "";
  return text.split(/\n+/).map((line) => line.trim()).find(Boolean) ?? "";
}

export function ConfigToggleRow({
  title,
  fieldName,
  description,
  checked,
  disabled = false,
  onCheckedChange,
}: {
  title: string;
  fieldName?: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div data-config-field={fieldName} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <label htmlFor={id} className="text-sm font-medium leading-5">
          {title}
        </label>
        {description ? (
          <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-muted-foreground" title={description}>
            {description}
          </p>
        ) : null}
      </div>
      <div className="shrink-0 sm:pt-0.5">
        <ConsoleSwitch
          id={id}
          checked={checked}
          disabled={disabled}
          ariaLabel={title}
          onCheckedChange={onCheckedChange}
        />
      </div>
    </div>
  );
}

export default function ConfigSwitchRows({
  fields,
  fieldValues,
  disabledFields,
  onValueChange,
}: {
  fields: readonly PluginConfigField[];
  fieldValues: Record<string, string>;
  disabledFields?: ReadonlySet<string>;
  onValueChange: (name: string, value: string) => void;
}) {
  return (
    <div className="min-w-0 divide-y divide-[var(--surface-divider)]">
      {fields.map((field) => {
        const title = fieldDisplayTitle(field);
        return (
          <ConfigToggleRow
            key={field.name}
            title={title}
            fieldName={field.name}
            description={compactDescription(field.description)}
            checked={switchChecked(field, fieldValues[field.name] ?? "")}
            disabled={disabledFields?.has(field.name)}
            onCheckedChange={(checked) => onValueChange(field.name, nextSwitchValue(field, checked))}
          />
        );
      })}
    </div>
  );
}
