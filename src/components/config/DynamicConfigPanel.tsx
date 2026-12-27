import ConfigSwitchRows, { isSwitchField } from "@/components/config/ConfigSwitchRows";
import PluginConfigFieldShell from "@/components/config/PluginConfigFieldShell";
import PluginConfigFormSection from "@/components/config/PluginConfigFormSection";
import type { PluginConfigField } from "@/api/console";
import type { PluginConfigFieldGroup } from "@/api/pallasTypes";
import { buildDynamicConfigGroups } from "@/utils/dynamicConfigPanelModel";
import { fieldDisplayTitle } from "@/utils/configFieldDisplay";
import { configFieldScore } from "@/config/globalSearch";
import { isCompactMobileConfigField, isWideConfigField } from "@/utils/pluginConfigFieldModel";

export default function DynamicConfigPanel({
  fields,
  dependencyFields = fields,
  search = "",
  targetField,
  targetVisit,
  searchSource = "",
  fieldGroups,
  fieldValues,
  onFieldChange,
  groupTitles,
  groupSubtitles,
  hideGroupHeaders = false,
  defaultOpen = true,
  guided = false,
}: {
  fields: PluginConfigField[];
  dependencyFields?: PluginConfigField[];
  search?: string;
  targetField?: string;
  targetVisit?: string;
  searchSource?: string;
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
  guided?: boolean;
}) {
  const groups = buildDynamicConfigGroups(fields, fieldGroups);
  const matches = groups.map((group) => {
    const title = groupTitles?.[group.id] ?? groupTitles?.[group.title] ?? group.title;
    const meta = fieldGroups?.find(item => item.id === group.id);
    const visible = !search ? group.fields : group.fields.filter(field =>
      configFieldScore(search, field.name, fieldDisplayTitle(field), field.env_key ?? "", field.description ?? "",
        title, String(meta?.area_title || meta?.area || ""), searchSource) >= 0);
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
              fields={dependencyFields} values={fieldValues}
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
        const reveal = targetField && visible.some(f => f.name === targetField) ? targetField : undefined;
        const allSwitch = !guided && !reveal && group.fields.every(isSwitchField);
        return (
          <PluginConfigFormSection
            key={`${group.id}:${Boolean(search)}`}
            revealKey={reveal ? `${reveal}:${targetVisit ?? ""}` : undefined}
            title={title}
            configFields={group.fields.map(field => field.name)}
            subtitle={search ? `匹配 ${visible.length} 项` : groupSubtitles?.[group.id] ?? group.subtitle ?? `共 ${group.fields.length} 项`}
            defaultOpen={Boolean(search || reveal) || (defaultOpen && !group.advanced)}
            sectionHeading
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
              visible.map((f) => guided ? (
                <GuidedField key={f.name} field={f} fields={dependencyFields} values={fieldValues} onChange={onFieldChange} />
              ) : (
                <PluginConfigFieldShell
                  key={f.name}
                  fields={dependencyFields} values={fieldValues}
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

function GuidedField({ field, fields, values, onChange }: {
  field: PluginConfigField; fields: PluginConfigField[]; values: Record<string, string>;
  onChange: (name: string, value: string) => void;
}) {
  let current: PluginConfigField | undefined = field;
  const visited = new Set<string>();
  let reason = "";
  while (current?.ui_depends_on && !visited.has(current.name)) {
    visited.add(current.name);
    const key: string = Object.keys(current.ui_depends_on)[0];
    if (!key) break;
    const expected = current.ui_depends_on[key];
    current = fields.find(item => item.name === key);
    if (values[key] !== expected) reason = `开启「${current ? fieldDisplayTitle(current) : key}」后生效`;
  }
  if (field.name === "cross_group_threshold" && values.corpus_share_mode === "group_only") {
    reason = "仅本群模式不使用跨群语料";
  }
  return <PluginConfigFieldShell
    fields={fields} values={values}
    inheriting={!!values[`inherit:${field.name}`]}
    onInherit={enabled => onChange(`inherit:${field.name}`, enabled ? "1" : "")}
    notice={sharingNotice(field.name, values)}
    className={isWideConfigField(field) ? "col-span-full" : !isCompactMobileConfigField(field) ? "plugin-config-form-item--mobile-wide" : undefined}
    field={field} modelValue={values[field.name] ?? ""} disabled={!!reason} disabledReason={reason}
    onValueChange={value => onChange(field.name, value)} />;
}

function sharingNotice(name: string, values: Record<string, string>) {
  const connected = values.community_enabled === "true";
  const contribute = values.community_contribute !== "false";
  switch (name) {
    case "repeater_learn_enabled":
      return values[name] === "false" ? "仍会记录消息、处理已排队任务并使用已有语料" : undefined;
    case "corpus_share_mode":
      if (values[name] === "group_only") return "接话只查本机本群语料；社区上传仍由基础配置控制";
      if (values[name] === "sharing_groups") return "仅与直接加入且启用接话语料的互通组共享；社区上传单独控制";
      return "其他群可能使用本群学到的回复";
    case "community_enabled":
      if (!connected) return "未启用社区接入；本机已保存的语料仍可使用";
      return contribute ? "只读请关闭「把新学到的回复上传到社区」" : "已关闭贡献；读取方式见「本机没有时查社区」";
    case "community_contribute":
      return contribute ? "社区允许贡献时，接入后可能上传关键词和回复原文" : "不再贡献新回复或同步历史语料，已上传内容不会撤回";
    case "remote_find_enabled":
      if (!connected) return "启用社区接入并配置有效口令后才能查询";
      if (values[name] === "prefetch") return "本机未命中时发送关键词，结果存入本机；预取不受查找顺序限制，仅本群模式跳过预取";
      if (values[name] === "sync" && values.merge_order !== "local") return "当场查询可能发送关键词；仅本群模式跳过社区查询";
      return "不联网查询；不影响社区贡献";
    case "corpus_backfill_enabled":
      if (values[name] !== "true") return "不主动同步历史语料";
      return connected && contribute ? "登记有效且社区允许贡献时，分批上传已有语料" : "当前不会同步；开启接入和贡献后可能上传已有语料";
  }
}
