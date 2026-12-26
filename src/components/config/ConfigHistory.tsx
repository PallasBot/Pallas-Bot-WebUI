import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { putPluginConfig } from "@/api/console";
import { consoleOpenapiGet, type ConsoleOpenapiPaths } from "@/api/consoleOpenapiClient";
import { axiosErrorDetail } from "@/api/http";
import { configApplicationMessage } from "@/components/configApplicationFeedback";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { invalidatePluginCatalogQueries } from "@/utils/catalogQueryInvalidation";
import { pushConsoleToast } from "@/utils/consoleToast";

type Change = { field: string; label: string; hidden?: boolean; before?: string | null; after?: string | null; groups?: string[] };
type Batch = { id: string; at: number; actor: string; changes: Change[] };
type Request = ConsoleOpenapiPaths["/pallas/api/plugins/{plugin_name}/config/history"]["get"];
type Target = { id: string; field?: string; group?: string };

export default function ConfigHistory({ plugin, blocked, revision }: { plugin: string; blocked: boolean; revision: number }) {
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState("");
  const [confirm, setConfirm] = useState<Target>();
  const client = useQueryClient();
  const history = useQuery({
    queryKey: ["config-history", plugin, revision], enabled: open, retry: false, gcTime: 0,
    queryFn: async ({ signal }) => {
      const rows = await consoleOpenapiGet<Request>(`/plugins/${encodeURIComponent(plugin)}/config/history`, { signal });
      if (!Array.isArray(rows)) throw new Error("配置历史响应异常");
      return rows as Batch[];
    },
  });
  const restore = useMutation({
    mutationFn: (target: Target) => putPluginConfig(plugin, { __rollback__: target }),
    onSuccess: response => {
      const result = configApplicationMessage(response, "配置已恢复");
      pushConsoleToast(result.message, result.failed ? "err" : "ok");
    },
    onSettled: async () => {
      setConfirm(undefined);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["plugin-config", plugin] }),
        client.invalidateQueries({ queryKey: ["plugin-config-raw", plugin] }),
        client.invalidateQueries({ queryKey: ["config-history", plugin] }),
        invalidatePluginCatalogQueries(client),
      ]);
    },
  });
  const rows = history.data ?? [];
  const groups = [...new Set(rows.flatMap(row => row.changes.flatMap(c => c.groups ?? [])))];
  const filtered = rows.filter(row => !group || row.changes.some(c => c.groups?.includes(group)));
  function action(target: Target, label: string) {
    const disabled = blocked || restore.isPending || history.isFetching || history.isError;
    if (target.id !== confirm?.id || target.field !== confirm.field || target.group !== confirm.group) {
      return <Button size="sm" variant="outline" disabled={disabled} onClick={() => setConfirm(target)}>{label}</Button>;
    }
    return <div className="flex flex-wrap items-center gap-2">
      <span>将立即写入{target.group ? `群 ${group}` : target.field ? "此项" : "整批"}的旧覆盖，继承项将读取当前下层配置</span>
      <Button size="sm" disabled={disabled} onClick={() => restore.mutate(target)}>确认恢复</Button>
      <Button size="sm" variant="outline" disabled={restore.isPending} onClick={() => setConfirm(undefined)}>取消</Button>
    </div>;
  }
  return <details className="mb-3 min-w-0 text-sm [overflow-wrap:anywhere]" onToggle={e => {
    setOpen(e.currentTarget.open);
    setConfirm(undefined);
  }}>
    <summary className="cursor-pointer py-2 font-medium text-primary">变更历史</summary>
    {open && <div className="space-y-3">
      <p className="text-xs text-muted-foreground">当前插件 {plugin} · 所有插件合计保留最近 100 批 · 受保护项不记录值，无法回滚</p>
      {blocked && <p>先保存或撤销草稿，再恢复历史配置</p>}
      {history.isLoading && <p role="status">读取历史中…</p>}
      {history.isError && <p role="alert">无法读取历史，检查 Bot 版本后重试 <Button size="sm" variant="outline" onClick={() => void history.refetch()}>重试</Button></p>}
      {restore.isError && <p role="alert">{axiosErrorDetail(restore.error) || "恢复失败，核对当前值后重试"}</p>}
      {(groups.length > 0 || group) && <Combobox ariaLabel="按群筛选变更" value={group || "all"}
        options={[{ value: "all", label: "全部群与全局" }, ...groups.map(value => ({ value, label: value }))]}
        onValueChange={id => { setGroup(id === "all" ? "" : id); setConfirm(undefined); }} />}
      {history.isSuccess && !filtered.length && <p>暂无匹配的配置变更</p>}
      {filtered.map(row => <section key={row.id} className="space-y-2 border-t pt-2">
        <p>{new Date(row.at * 1000).toLocaleString()} · {row.actor}</p>
        {row.changes.filter(c => !group || c.groups?.includes(group)).map(c => {
          const isolated = group && c.before != null && c.after != null;
          function display(raw?: string | null) {
            if (raw == null) return "继承";
            return isolated ? JSON.stringify(JSON.parse(raw)[group]) ?? "继承全局" : raw || "空值";
          }
          return <div key={c.field} className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0">{c.label} · {c.hidden ? "仅记录变更" : `${display(c.before)} → ${display(c.after)}`}</span>
            {!c.hidden && (!group || isolated) && action({ id: row.id, field: c.field, ...(group ? { group } : {}) }, group ? "恢复该群" : "恢复此项")}
            {group && !isolated && <span>覆盖来源已改变，清除筛选后可恢复完整字段</span>}
          </div>;
        })}
        {!group && row.changes.length > 1 && !row.changes.some(c => c.hidden) && action({ id: row.id }, "整次回滚")}
      </section>)}
    </div>}
  </details>;
}
