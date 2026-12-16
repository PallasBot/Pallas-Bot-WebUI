import ConfigSectionHeading from "@/components/config/ConfigSectionHeading";
import type { PluginConfigField } from "@/api/console";
import PluginConfigFieldShell from "@/components/config/PluginConfigFieldShell";

const groups = [
  { title: "干员资料", description: "结构化干员查询，以及缺少本地资源时的同步。", names: ["arknights_kb_enabled", "arknights_kb_auto_sync"] },
  { title: "PRTS 语料范围", description: "使用已安装的 PRTS 资料包。可以单独纳入《明日方舟：终末地》语料。", names: ["prts_corpus_enabled", "prts_corpus_packs", "prts_corpus_include_endfield"] },
  { title: "检索与原文读取", description: "控制一次查询的返回条数，以及一次读取原文的上限。", names: ["prts_corpus_search_limit", "prts_corpus_read_max_lines", "prts_corpus_read_max_chars"] },
  { title: "下载与资源上限", description: "下载超时与本地语料的数据预算。更改两项本地数据预算后，需要重启 Bot 或独立 MCP 服务。", names: ["prts_corpus_download_timeout_sec", "prts_corpus_cache_max_mb", "prts_corpus_query_max_mb"] },
];

export default function ArknightsKnowledgeForm({
  fields, fieldValues, onFieldChange,
}: {
  fields: PluginConfigField[];
  fieldValues: Record<string, string>;
  onFieldChange: (name: string, value: string) => void;
}) {
  const known = new Set(groups.flatMap((group) => group.names));
  const byName = new Map(fields.map((field) => [field.name, field]));
  const content = groups.map(({ names, ...group }) => ({
    ...group,
    fields: names.flatMap((name) => {
      const field = byName.get(name);
      return field ? [field] : [];
    }),
  }));
  content.push({
    title: "其他设置", description: "当前 Bot 提供的其他参数。",
    fields: fields.filter((field) => !known.has(field.name)),
  });

  return (
    <div className="space-y-5">
      {content.filter((group) => group.fields.length).map(({ title, description, fields }) => (
        <section key={title} className="min-w-0 space-y-3" aria-label={title}>
          <ConfigSectionHeading title={title} description={description} />
          <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">
            {fields.map((field) => (
              <PluginConfigFieldShell
                key={field.name}
                field={field}
                modelValue={fieldValues[field.name] ?? ""}
                onValueChange={(value) => onFieldChange(field.name, value)}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
