import { Fragment } from "react";
import ConfigFieldsCard from "@/components/config/ConfigFieldsCard";
import { Database, RefreshCw } from "lucide-react";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import ConsoleHint from "@/components/ConsoleHint";
import ConfigSectionHeading from "@/components/config/ConfigSectionHeading";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchKnowledgeResources, prepareKnowledgeResources, type PluginConfigField } from "@/api/console";
import { Button } from "@/components/ui/button";
import PluginConfigFieldShell from "@/components/config/PluginConfigFieldShell";

const groups = [
  { title: "干员资料", description: "结构化干员查询，以及缺少本地资源时的同步", names: ["arknights_kb_enabled", "arknights_kb_auto_sync"] },
  { title: "PRTS 语料范围", description: "使用已安装的 PRTS 资料包；可以单独纳入《明日方舟：终末地》语料", names: ["prts_corpus_enabled", "prts_corpus_packs", "prts_corpus_include_endfield"] },
  { title: "检索与原文读取", description: "控制一次查询的返回条数，以及一次读取原文的上限", names: ["prts_corpus_search_limit", "prts_corpus_read_max_lines", "prts_corpus_read_max_chars"] },
  { title: "下载与资源上限", description: "下载超时与本地语料的数据预算；更改两项本地数据预算后，需要重启 Bot 或独立 MCP 服务", names: ["prts_corpus_download_timeout_sec", "prts_corpus_cache_max_mb", "prts_corpus_query_max_mb"] },
];

const resourceKey = ["common-config", "arknights_kb", "resources"];
const stages = {
  structured: "正在同步干员和敌人资料",
  corpus: "正在更新 PRTS 语料",
  checking: "正在检查资料和检索索引",
  failed: "准备失败，请检查网络、磁盘空间和语料范围后重试",
};

function ResourceStatus() {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: resourceKey,
    queryFn: fetchKnowledgeResources,
    refetchInterval: ({ state: { data } }) => data && data.stage !== "idle" && data.stage !== "failed" ? 2000 : false,
  });
  const prepare = useMutation({
    mutationFn: prepareKnowledgeResources,
    onSuccess: (data) => client.setQueryData(resourceKey, data),
  });
  const data = query.data;
  if (query.isError) return <Card><CardContent className="flex flex-wrap items-center justify-between gap-2 p-3 sm:p-4">
    <p className="text-sm text-muted-foreground" role="status">暂时无法读取资料状态</p>
    <Button size="sm" variant="outline" icon={RefreshCw} iconMotion="spin" onClick={() => void query.refetch()}>重新读取资料状态</Button>
  </CardContent></Card>;
  if (!data) return <Card><CardContent className="p-3 sm:p-4"><p role="status" className="text-sm text-muted-foreground">正在检查本地资料…</p></CardContent></Card>;
  const busy = prepare.isPending || (data.stage !== "idle" && data.stage !== "failed");
  const state = !data.enabled ? "知识库未启用" : data.stage === "idle"
    ? (data.ready ? "资料已就绪" : "资料尚未备齐") : stages[data.stage];
  const tone = !data.enabled ? "secondary" : data.stage === "failed" ? "danger"
    : busy ? "info" : data.ready ? "success" : "warn";
  return (
    <Card role="region" aria-label="知识库资料">
      <CardContent className="space-y-3 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <CardTitle density="compact" withIcon><Database className="size-4 text-muted-foreground" aria-hidden />资料状态</CardTitle>
            <Badge size="compact" variant={tone} role="status">{state}</Badge>
          </div>
          {data.enabled && <Button size="sm" variant="outline" icon={RefreshCw} iconMotion="spin" iconBusy={busy} disabled={busy} onClick={() => prepare.mutate()}>
            {data.stage === "failed" ? "重试准备" : data.ready ? "检查更新" : "准备资料"}
          </Button>}
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-[var(--surface-divider)] pt-3 sm:grid-cols-4">
          {([["干员", data.operators], ["敌人", data.enemies], ["语料包", data.packs], ["文档", data.documents]] as const).map(([label, value]) =>
            <div key={label} className="min-w-0 space-y-1">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="text-lg font-semibold tabular-nums [overflow-wrap:anywhere]">{Number.isFinite(value) ? value.toLocaleString("zh-CN") : "—"}</dd>
            </div>
          )}
        </dl>
        <ConsoleHint>按已保存的设置同步；开启自动同步后，启用知识库或变更语料范围并保存时会自动下载，首次可能占用较多流量和磁盘空间</ConsoleHint>
        {prepare.isError && <p role="alert" className="text-xs text-destructive">未能启动准备任务，请检查写入权限和知识库开关后重试</p>}
      </CardContent>
    </Card>
  );
}

export default function ArknightsKnowledgeForm({
  fields, fieldValues, onFieldChange, fieldsCard = false,
}: {
  fields: PluginConfigField[];
  fieldValues: Record<string, string>;
  onFieldChange: (name: string, value: string) => void;
  fieldsCard?: boolean;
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
    title: "其他设置", description: "当前 Bot 提供的其他参数",
    fields: fields.filter((field) => !known.has(field.name)),
  });

  const FieldsSurface = fieldsCard ? ConfigFieldsCard : Fragment;
  return (
    <div className="space-y-5">
      <ResourceStatus />
      <FieldsSurface>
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
      </FieldsSurface>
    </div>
  );
}
