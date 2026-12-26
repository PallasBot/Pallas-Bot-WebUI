import ConfigSwitchRows, { isSwitchField } from "@/components/config/ConfigSwitchRows";
import PluginConfigFieldShell from "@/components/config/PluginConfigFieldShell";
import PluginConfigFormSection from "@/components/config/PluginConfigFormSection";
import type { PluginConfigField } from "@/api/console";
import type { PluginConfigFieldGroup } from "@/api/pallasTypes";
import { buildDynamicConfigGroups } from "@/utils/dynamicConfigPanelModel";
import { fieldDisplayTitle } from "@/utils/configFieldDisplay";
import { isCompactMobileConfigField, isWideConfigField } from "@/utils/pluginConfigFieldModel";

export default function DynamicConfigPanel({
  fields,
  search = "",
  fieldGroups,
  fieldValues,
  onFieldChange,
  groupTitles,
  groupSubtitles,
  hideGroupHeaders = false,
  defaultOpen = true,
}: {
  fields: PluginConfigField[];
  search?: string;
  fieldGroups?: PluginConfigFieldGroup[];
  fieldValues: Record<string, string>;
  onFieldChange: (name: string, value: string) => void;
  /** group.id 或 group.title → 分组标题覆盖 */
  groupTitles?: Record<string, string>;
  /** group.id → 副文案（覆盖默认「共 N 项」） */
  groupSubtitles?: Record<string, string>;
  /** 嵌入外层分区时去掉内部分组标题，避免嵌套卡标题偏小 */
  hideGroupHeaders?: boolean;
  defaultOpen?: boolean;
}) {
  const groups = buildDynamicConfigGroups(fields, fieldGroups);
  const matches = groups.map((group) => {
    const title = groupTitles?.[group.id] ?? groupTitles?.[group.title] ?? group.title;
    const visible = !search || title.toLowerCase().includes(search) ? group.fields : group.fields.filter(
      (field) => [fieldDisplayTitle(field), field.name, field.env_key, field.description]
        .some((text) => text?.toLowerCase().includes(search)),
    );
    return { group, title, visible };
  }).filter(({ visible }) => visible.length);
  if (search && !matches.length) {
    return <p role="status" className="text-sm text-muted-foreground">没有匹配的配置项</p>;
  }

  if (hideGroupHeaders) {
    return (
      <>
        {matches.flatMap(({ visible }) =>
          visible.map((f) => (
            <PluginConfigFieldShell
              key={f.name}
              field={f}
              modelValue={fieldValues[f.name] ?? ""}
              onValueChange={(v) => onFieldChange(f.name, v)}
            />
          )),
        )}
      </>
    );
  }

  return (
    <div className={groups.length > 1 ? "space-y-5" : "space-y-4"}>
      {matches.map(({ group, title, visible }) => {
        const allSwitch = group.fields.every(isSwitchField);
        return (
          <PluginConfigFormSection
            key={`${group.id}:${Boolean(search)}`}
            title={title}
            subtitle={search ? `匹配 ${visible.length} 项` : groupSubtitles?.[group.id] ?? group.subtitle ?? `共 ${group.fields.length} 项`}
            defaultOpen={Boolean(search) || (defaultOpen && !group.advanced)}
            sectionHeading={groups.length > 1}
            grid={!allSwitch}
            bodyClassName={!allSwitch ? "plugin-config-form-grid--adaptive-mobile" : undefined}
          >
            {allSwitch ? (
              <ConfigSwitchRows
                fields={visible}
                fieldValues={fieldValues}
                onValueChange={onFieldChange}
              />
            ) : (
              visible.map((f) => (
                <PluginConfigFieldShell
                  key={f.name}
                  className={isWideConfigField(f) ? "col-span-full" : !isCompactMobileConfigField(f) ? "plugin-config-form-item--mobile-wide" : undefined}
                  field={f}
                  modelValue={fieldValues[f.name] ?? ""}
                  onValueChange={(v) => onFieldChange(f.name, v)}
                />
              ))
            )}
          </PluginConfigFormSection>
        );
      })}
    </div>
  );
}
