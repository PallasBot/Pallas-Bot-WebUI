import { useId, useState, type ReactNode } from "react";
import { ChevronDown, History } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatLocalDateTime } from "@/utils/localDateTime";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { putPluginConfig } from "@/api/console";
import { consoleOpenapiGet, type ConsoleOpenapiPaths } from "@/api/consoleOpenapiClient";
import { axiosErrorDetail } from "@/api/http";
import { configApplicationMessage } from "@/components/configApplicationFeedback";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { invalidatePluginCatalogQueries } from "@/utils/catalogQueryInvalidation";
import { pushConsoleToast } from "@/utils/consoleToast";

type Request = ConsoleOpenapiPaths["/pallas/api/plugins/{plugin_name}/config/history"]["get"];
type Target = { id: string; field?: string; group?: string };

export default function ConfigHistory({ plugin, blocked, revision, version, trailing, fieldNames }: {
  plugin: string; blocked: boolean; revision: number; version?: string | null; trailing?: ReactNode; fieldNames?: ReadonlySet<string>;
}) {
  const [open, setOpen] = useState(false);
  const historyId = useId();
  const [group, setGroup] = useState("");
  const [confirm, setConfirm] = useState<Target & { version?: string | null }>();
  const client = useQueryClient();
  const history = useQuery({
    queryKey: ["config-history", plugin, revision], enabled: open, retry: false, gcTime: 0,
    queryFn: async ({ signal }) => {
      const rows = await consoleOpenapiGet<Request>(`/plugins/${encodeURIComponent(plugin)}/config/history`, { signal });
      if (!Array.isArray(rows)) throw new Error("配置历史响应异常");
      return rows;
    },
  });
  const restore = useMutation({
    mutationFn: (target: Target) => confirm?.version
      ? putPluginConfig(plugin, { __rollback__: target }, confirm.version)
      : putPluginConfig(plugin, { __rollback__: target }),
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
  const rows = (history.data ?? []).flatMap(row => {
    const changes = fieldNames ? row.changes.filter(c => fieldNames.has(c.field)) : row.changes;
    return changes.length ? [{ ...row, changes, partial: changes.length !== row.changes.length }] : [];
  });
  const groups = [...new Set(rows.flatMap(row => row.changes.flatMap(c => c.groups ?? [])))];
  const filtered = rows.filter(row => !group || row.changes.some(c => c.groups?.includes(group)));
  function action(target: Target, label: string) {
    const disabled = blocked || restore.isPending || history.isFetching || history.isError;
    if (target.id !== confirm?.id || target.field !== confirm.field || target.group !== confirm.group) {
      return <Button size="sm" variant="outline" disabled={disabled} onClick={() => setConfirm({ ...target, version })}>{label}</Button>;
    }
    return <div className="flex flex-wrap items-center gap-2">
      <span>将立即写入{target.group ? `群 ${group}` : target.field ? "此项" : "整批"}的旧覆盖，继承项将读取当前下层配置</span>
      <Button size="sm" disabled={disabled} onClick={() => restore.mutate(target)}>确认恢复</Button>
      <Button size="sm" variant="outline" disabled={restore.isPending} onClick={() => setConfirm(undefined)}>取消</Button>
    </div>;
  }
  return <div className="mb-3 min-w-0 border-b border-[var(--surface-divider)] pb-2 text-sm [overflow-wrap:anywhere]">
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
      <Button type="button" size="sm" variant="ghost" icon={History} className="shrink-0 px-1.5"
        aria-expanded={open} aria-controls={historyId}
        onClick={() => { setOpen(!open); setConfirm(undefined); }}>
        变更历史
        <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground", open && "rotate-180")} aria-hidden />
      </Button>
      {trailing}
    </div>
    {open && <div id={historyId} className="space-y-3 py-3">
      <p className="text-xs leading-relaxed text-muted-foreground">全部插件合计保留最近 100 批；受保护项不记录值，无法回滚</p>
      {blocked && <p className="text-xs text-muted-foreground">先保存或撤销草稿，再恢复历史配置</p>}
      {history.isLoading && <p role="status">读取历史中…</p>}
      {history.isError && <p role="alert">无法读取历史，检查 Bot 版本后重试 <Button size="sm" variant="outline" onClick={() => void history.refetch()}>重试</Button></p>}
      {restore.isError && <p role="alert">{axiosErrorDetail(restore.error) || "恢复失败，核对当前值后重试"}</p>}
      {(groups.length > 0 || group) && <Combobox ariaLabel="按群筛选变更" value={group || "all"}
        options={[{ value: "all", label: "全部群与全局" }, ...groups.map(value => ({ value, label: value }))]}
        onValueChange={id => { setGroup(id === "all" ? "" : id); setConfirm(undefined); }} />}
      {history.isSuccess && !filtered.length && <p>暂无匹配的配置变更</p>}
      {filtered.map(row => <section key={row.id} className="space-y-2 border-t border-[var(--surface-divider)] pt-3">
        <p className="text-xs tabular-nums text-muted-foreground">{formatLocalDateTime(new Date(row.at * 1000), "compact")} · {row.actor}</p>
        {row.changes.filter(c => !group || c.groups?.includes(group)).map(c => {
          const isolated = group && c.before != null && c.after != null;
          function display(raw?: string | null) {
            if (raw == null) return "继承";
            return isolated ? JSON.stringify(JSON.parse(raw)[group]) ?? "继承全局" : raw || "空值";
          }
          return <div key={c.field} className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{c.label} · {c.hidden ? "仅记录变更" : `${display(c.before)} → ${display(c.after)}`}</span>
            {!c.hidden && (!group || isolated) && action({ id: row.id, field: c.field, ...(group ? { group } : {}) }, group ? "恢复该群" : "恢复此项")}
            {group && !isolated && <span>覆盖来源已改变，清除筛选后可恢复完整字段</span>}
          </div>;
        })}
        {!group && !row.partial && row.changes.length > 1 && !row.changes.some(c => c.hidden) && action({ id: row.id }, "整次回滚")}
      </section>)}
    </div>}
  </div>;
}
