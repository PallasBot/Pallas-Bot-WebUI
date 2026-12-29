import { queryKeys } from "@/api/queryKeys";
import { useDraftProtection } from "@/components/DraftProtection";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useSearchParams } from "react-router-dom";
import { Blocks, History, Plus, Shield, ShieldBan, Users } from "lucide-react";
import { axiosErrorDetail } from "@/api/http";
import {
  fetchBlacklistAuditLatest, fetchDbTableRows, fetchGroupConfigById, fetchGroupConfigs, fetchPluginConfig,
  fetchPluginGovernance, fetchPlugins, fetchUserConfigs,
  putGroupConfig, putPluginConfig, putPluginGovernance, putUserConfig,
} from "@/api/fullConsole";
import { configTarget, useConfigTargetReveal } from "@/hooks/useConfigTargetReveal";
import PageMasthead from "@/components/PageMasthead";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import RefreshIconButton from "@/components/RefreshIconButton";
import SegTabs from "@/components/SegTabs";
import SearchInput from "@/components/SearchInput";
import StateBlock from "@/components/StateBlock";
import ChromeTools, { CHROME_SEARCH_INPUT, CHROME_SELECT_TRIGGER } from "@/components/ChromeTools";
import ConsolePagerBar from "@/components/ConsolePagerBar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Combobox } from "@/components/ui/combobox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useConsolePrefs } from "@/hooks/useConsolePrefs";
import { pushConsoleToast } from "@/utils/consoleToast";
import { fieldModel } from "@/utils/pluginConfigFieldModel";
import { configApplicationMessage } from "@/components/configApplicationFeedback";
import { invalidatePluginCatalogQueries } from "@/utils/catalogQueryInvalidation";
import { slicePage } from "@/utils/paginate";
import { activeBans, banKey, LIMIT, matchesBan, operatorLabel, SCOPES, timeLabel, validAccountId, type ActiveBan, type Scope } from "@/features/blacklist/model";
import "@/styles/blacklist.css";

const TABS = [{ value: "active", label: "现行名单" }, { value: "plugins", label: "插件限制" }, { value: "audit", label: "操作记录" }, { value: "rules", label: "自动规则" }] as const;
type Tab = typeof TABS[number]["value"];
type ScopeChoice = Scope | "all";
type Edit = { action: "ban" | "unban"; scope: Scope | "plugin"; id: string; group: string; plugin: string; reason: string };
const NEW_EDIT = { action: "ban", id: "", group: "", plugin: "", reason: "" } as const;

function BlacklistTime({ value }: { value: unknown }) {
  const full = timeLabel(value);
  return <time className="blacklist-time tabular-nums text-xs text-muted-foreground" title={full} aria-label={full}>
    <span className="blacklist-time__wide">{full}</span>
    <span className="blacklist-time__compact" aria-hidden>{timeLabel(value, true)}</span>
  </time>;
}

type BlacklistColumn = "id" | "scope" | "reason" | "operator" | "time" | "actions" | "action";
const COLUMN_TITLES: Record<BlacklistColumn, string> = {
  id: "QQ / 群号", scope: "范围", reason: "封禁原因", operator: "操作者",
  time: "时间", actions: "操作", action: "操作类型",
};

function BlacklistTable({ label, variant, columns, children }: {
  label: string; variant: "active" | "audit" | "plugin"; columns: readonly BlacklistColumn[]; children: ReactNode;
}) {
  return <div className="blacklist-table-region">
    <table role="table" aria-label={label} className={`blacklist-table blacklist-table--${variant}`}>
      <colgroup>{columns.map(column => <col key={column} className={`blacklist-col--${column}`} />)}</colgroup>
      <thead role="rowgroup">
        <tr role="row">{columns.map(column => <th role="columnheader" scope="col" key={column} className={`blacklist-cell--${column}`}>
          {variant === "plugin" && column === "id" ? "QQ 号" : COLUMN_TITLES[column]}
        </th>)}</tr>
      </thead>
      <tbody role="rowgroup">{children}</tbody>
    </table>
  </div>;
}

function Count({ label, value }: { label: string; value: number | null }) {
  return <div className="min-w-0 px-3 py-2.5"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-xl font-semibold tabular-nums">{value ?? "—"}</p></div>;
}

function ScopeSelect({ value, onChange, allowAll }: { value: ScopeChoice; onChange: (value: ScopeChoice) => void; allowAll?: boolean }) {
  return <Select value={value} onValueChange={v => onChange(v as ScopeChoice)}>
    <SelectTrigger aria-label="封禁范围" className={allowAll ? CHROME_SELECT_TRIGGER : "w-full"}><SelectValue /></SelectTrigger>
    <SelectContent>
      {allowAll ? <SelectItem value="all">全部范围</SelectItem> : null}
      {Object.entries(SCOPES).map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}
    </SelectContent>
  </Select>;
}

export default function BlacklistPage() {
  const qc = useQueryClient();
  const prefs = useConsolePrefs();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const configRoot = useRef<HTMLDivElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const requestedTab = params.get("tab");
  const tab: Tab = TABS.find(item => item.value === requestedTab)?.value ?? "active";
  useConfigTargetReveal(configRoot, configTarget(location.search, location.hash, location.key), tab === "rules");
  const q = params.get("q") ?? "";
  const rawScope = params.get("scope");
  const scope = (rawScope && Object.hasOwn(SCOPES, rawScope) ? rawScope : "all") as ScopeChoice;
  const plugin = params.get("plugin") ?? "";
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(prefs.tablePageSize);
  const [auditQuery, setAuditQuery] = useState(q.trim());
  const [editing, setEditing] = useState<Edit | null>(null);
  const [initialEdit, setInitialEdit] = useState<Edit | null>(null);
  useDraftProtection(editing != null && (
    editing.id !== initialEdit?.id || editing.group !== initialEdit?.group ||
    editing.scope !== initialEdit?.scope || editing.reason !== initialEdit?.reason
  ));

  function startEdit(edit: Edit) {
    setInitialEdit(edit);
    setEditing(edit);
  }

  function filter(next: Record<string, string>) {
    setPage(1);
    setParams(previous => {
      const updated = new URLSearchParams(previous);
      Object.entries(next).forEach(([key, value]) => value ? updated.set(key, value) : updated.delete(key));
      return updated;
    }, { replace: true });
  }

  function clearFilters() {
    filter(tab === "active" ? { q: "", scope: "" } : { q: "" });
    searchField.current?.focus();
  }

  useEffect(() => {
    const timer = setTimeout(() => setAuditQuery(q.trim()), 250);
    return () => clearTimeout(timer);
  }, [q]);
  useEffect(() => setPage(1), [tab, q, scope, plugin]);

  const users = useQuery({ queryKey: ["user-configs"], queryFn: () => fetchUserConfigs(LIMIT), enabled: tab === "active" });
  const groups = useQuery({ queryKey: ["group-configs"], queryFn: () => fetchGroupConfigs(LIMIT), enabled: tab === "active" });
  const pluginList = useQuery({ queryKey: queryKeys.pluginsCatalog, queryFn: () => fetchPlugins(), enabled: tab === "plugins" });
  const governance = useQuery({ queryKey: ["plugin-governance", plugin], queryFn: () => fetchPluginGovernance(plugin), enabled: tab === "plugins" && !!plugin });
  const support = useQuery({
    queryKey: ["blacklist-audit-support"],
    queryFn: () => fetchDbTableRows({ table: "blacklist_audit", limit: 1, q: "" }),
    enabled: tab === "active",
    retry: false, staleTime: 60_000,
  });
  const audit = useQuery({
    queryKey: ["blacklist-audit", auditQuery, page, pageSize],
    queryFn: () => fetchDbTableRows({ table: "blacklist_audit", q: auditQuery, offset: (page - 1) * pageSize, limit: pageSize }),
    enabled: tab === "audit" && auditQuery === q.trim(),
  });
  const greeting = useQuery({ queryKey: ["plugin-config", "greeting"], queryFn: () => fetchPluginConfig("greeting"), enabled: tab === "rules", retry: false });
  const kickField = greeting.data?.fields.find(field => field.name === "enable_kick_ban" && field.kind === "bool");
  const saveRule = useMutation({
    mutationFn: (value: boolean) => putPluginConfig("greeting", { enable_kick_ban: value },
      ...(greeting.data?.revision ? [greeting.data.revision] : [])),
    onSuccess: async result => {
      qc.setQueryData(["plugin-config", "greeting"], result);
      await qc.invalidateQueries({ queryKey: ["plugin-config-raw", "greeting"] });
      const feedback = configApplicationMessage(result, "自动拉黑规则已保存");
      pushConsoleToast(feedback.message, feedback.failed ? "err" : "ok");
    },
    onError: error => {
      pushConsoleToast(axiosErrorDetail(error), "err");
      void qc.invalidateQueries({ queryKey: ["plugin-config", "greeting"] });
    },
  });

  const allRows = useMemo(() => activeBans(users.data ?? [], groups.data ?? []), [users.data, groups.data]);
  const rows = allRows.filter(row => (scope === "all" || row.scope === scope) && matchesBan(row, q));
  const pluginOptions = (pluginList.data ?? []).map(row => ({ value: row.resolved_plugin_id || row.name, label: row.metadata?.name || row.name, keywords: `${row.name} ${row.module}` }));
  const pluginRows = (governance.data?.blocked_user_ids ?? []).filter(id => String(id).includes(q.trim()));
  const auditSupported = !auditQuery || audit.data?.query === auditQuery;
  const canRecordReason = support.data?.query === "";
  const capped = (users.data?.length ?? 0) >= LIMIT || (groups.data?.length ?? 0) >= LIMIT;
  const activeUnavailable = users.isError || groups.isError;
  const shownRows = slicePage(rows, page, pageSize);
  const visibleTargets = shownRows.map(banKey);
  const latest = useQuery({
    queryKey: ["blacklist-audit-latest", visibleTargets],
    queryFn: () => fetchBlacklistAuditLatest(visibleTargets),
    enabled: tab === "active" && canRecordReason && visibleTargets.length > 0,
    retry: false,
  });
  const latestByKey = new Map((latest.data ?? []).map(row => [
    `${row.target_type}:${row.target_type === "group_user" ? row.group_id : ""}:${row.target_id}`, row,
  ]));

  const change = useMutation({
    mutationFn: async (entry: Edit) => {
      const id = validAccountId(entry.id);
      if (id == null) throw new Error(entry.scope === "group" ? "请输入有效群号" : "请输入有效 QQ 号");
      const banned = entry.action === "ban";
      const reason = entry.reason.trim();
      const reasonFields = canRecordReason && reason ? { audit_reason: reason } : {};
      if (entry.scope === "plugin") {
        if (!entry.plugin) throw new Error("请选择插件");
        const current = await fetchPluginGovernance(entry.plugin);
        const set = new Set(current.blocked_user_ids ?? []);
        if (banned) set.add(id); else set.delete(id);
        await putPluginGovernance(entry.plugin, { blocked_user_ids: [...set].sort((a, b) => a - b) });
      } else if (entry.scope === "user") {
        await putUserConfig(id, { banned, ...reasonFields });
      } else if (entry.scope === "group") {
        await putGroupConfig(id, { banned, ...reasonFields });
      } else {
        const groupId = validAccountId(entry.group);
        if (groupId == null) throw new Error("请输入有效群号");
        const current = await fetchGroupConfigById(groupId);
        const set = new Set(current.blocked_user_ids ?? []);
        if (banned) set.add(id); else set.delete(id);
        await putGroupConfig(groupId, { blocked_user_ids: [...set].sort((a, b) => a - b), ...reasonFields });
      }
    },
    onSuccess: async (_result, entry) => {
      pushConsoleToast(entry.action === "ban" ? "限制已添加" : "限制已解除", "ok");
      setEditing(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["user-configs"] }),
        qc.invalidateQueries({ queryKey: ["group-configs"] }),
        qc.invalidateQueries({ queryKey: ["blacklist-audit"] }),
        qc.invalidateQueries({ queryKey: ["blacklist-audit-latest"] }),
        entry.scope === "plugin" ? qc.invalidateQueries({ queryKey: ["plugin-governance", entry.plugin] }) : Promise.resolve(),
        entry.scope === "plugin" ? invalidatePluginCatalogQueries(qc) : Promise.resolve(),
      ]);
    },
  });

  const displayedTotal = tab === "active" ? rows.length : tab === "plugins" ? pluginRows.length : auditSupported ? audit.data?.total ?? 0 : 0;
  useEffect(() => {
    if (tab === "audit" && (!audit.data || audit.isFetching || auditQuery !== q.trim())) return;
    setPage(current => Math.min(current, Math.max(1, Math.ceil(displayedTotal / pageSize))));
  }, [tab, displayedTotal, pageSize, audit.data, audit.isFetching, auditQuery, q]);

  function openAdd() {
    change.reset();
    const target = (scope === "user" || scope === "group" || tab === "plugins") && validAccountId(q) != null ? q : "";
    const groupContext = params.get("group") ?? "";
    startEdit({ ...NEW_EDIT, id: target,
      scope: tab === "plugins" ? "plugin" : scope === "all" ? groupContext ? "group_user" : "user" : scope,
      group: groupContext, plugin });
  }
  function openRemove(row: ActiveBan | { scope: "plugin"; id: number }) {
    change.reset();
    startEdit({ ...NEW_EDIT, action: "unban", scope: row.scope, id: String(row.id), group: "groupId" in row ? String(row.groupId ?? "") : "", plugin });
  }
  function refresh() {
    if (tab === "active") { void users.refetch(); void groups.refetch(); void support.refetch(); if (canRecordReason && visibleTargets.length) void latest.refetch(); }
    if (tab === "plugins") { void pluginList.refetch(); if (plugin) void governance.refetch(); }
    if (tab === "audit") void audit.refetch();
    if (tab === "rules") void greeting.refetch();
  }
  const busy = tab === "active" ? users.isFetching || groups.isFetching :
    tab === "plugins" ? pluginList.isFetching || governance.isFetching : tab === "audit" ? audit.isFetching : greeting.isFetching;

  const pagination = (total: number, shownCount: number) => <ConsolePagerBar page={page} pageSize={pageSize}
    total={total} shownCount={shownCount} busy={busy} onPageChange={setPage}
    onPageSizeChange={size => { setPageSize(size); setPage(1); prefs.setTablePageSize(size); }} />;
  const shownPluginRows = slicePage(pluginRows, page, pageSize);
  const auditRows = audit.data?.rows ?? [];

  return (
    <div ref={configRoot} className="blacklist-page page-fill page-viewport min-w-0">
      <PageMasthead title="黑名单" responsiveActions actions={
        <RefreshIconButton busy={busy} label="刷新" showLabel onClick={refresh} />
      } />
      <SegTabs ariaLabel="黑名单分区" tone="accent" fullOnNarrow className="page-pinned" listClassName="self-start" value={tab} options={TABS}
        onValueChange={next => filter({ tab: next === "active" ? "" : next, q: "" })} />

      {tab === "active" ? (
        <ChromeTools wrapOnNarrow>
          <SearchInput ref={searchField} className="min-w-[8rem] flex-1 basis-[8rem]" inputClassName={CHROME_SEARCH_INPUT} aria-label="搜索现行名单"
            placeholder="搜索 QQ、群号或范围" value={q} onValueChange={value => filter({ q: value })} />
          <ScopeSelect value={scope} onChange={value => filter({ scope: value === "all" ? "" : value })} allowAll />
          <Button type="button" size="sm" icon={Plus} onClick={openAdd} disabled={activeUnavailable}>添加封禁</Button>
        </ChromeTools>
      ) : null}
      {tab === "plugins" ? (
        <ChromeTools wrapOnNarrow>
          <Combobox value={plugin} onValueChange={value => filter({ plugin: value })} ariaLabel="选择插件"
            placeholder="选择插件" searchPlaceholder="搜索插件名…" options={pluginOptions}
            triggerClassName="min-w-[8rem] max-w-full flex-1" />
          <SearchInput ref={searchField} className="min-w-[7rem] flex-1" inputClassName={CHROME_SEARCH_INPUT} aria-label="搜索插件限制"
            placeholder="搜索 QQ" value={q} onValueChange={value => filter({ q: value })} />
          <Button type="button" size="sm" icon={Plus} disabled={!plugin || !governance.data || governance.isError} onClick={openAdd}>添加限制</Button>
        </ChromeTools>
      ) : null}
      {tab === "audit" ? (
        <ChromeTools wrapOnNarrow>
          <SearchInput ref={searchField} className="min-w-[8rem] flex-1" inputClassName={CHROME_SEARCH_INPUT} aria-label="搜索黑名单操作记录"
            placeholder="搜索完整 QQ、群号、封禁原因、操作人…" value={q} maxLength={128} onValueChange={value => filter({ q: value })} />
        </ChromeTools>
      ) : null}
      <div className="page-viewport__body">

      {tab === "active" ? <>
        <Card className="overflow-hidden shadow-none">
          <div className="grid grid-cols-3 divide-x divide-[var(--blacklist-divider)]">
            <Count label="全局用户" value={users.data ? allRows.filter(row => row.scope === "user").length : null} />
            <Count label="封禁群" value={groups.data ? allRows.filter(row => row.scope === "group").length : null} />
            <Count label="群内用户" value={groups.data ? allRows.filter(row => row.scope === "group_user").length : null} />
          </div>
        </Card>

        <Card className="shadow-none">
          <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-[var(--blacklist-divider)] p-3">
            <CardTitle withIcon><PanelTitleIcon icon={ShieldBan} />现行名单</CardTitle>
            <span className="text-xs text-muted-foreground">{rows.length} 条</span>
          </CardHeader>
          <CardContent className="space-y-3 p-3">
            {activeUnavailable ? <p role="alert" className="text-sm text-destructive">部分名单加载失败，以下仅展示已读取的记录</p> : null}
            {latest.isError ? <p role="alert" className="text-xs text-destructive">无法读取现行封禁的审计摘要</p> : null}
            {capped ? <p role="status" className="text-xs text-muted-foreground">已达到配置读取上限；名单可能不完整，可在操作记录中继续查询</p> : null}
            <StateBlock loading={users.isPending || groups.isPending} empty={!rows.length && !activeUnavailable} emptyText={q.trim() || scope !== "all" ? "没有匹配的限制" : "暂无封禁记录"}>
              <BlacklistTable label="现行封禁" variant="active" columns={["id", "scope", "reason", "operator", "time", "actions"]}>
                {shownRows.map(row => {
                  const recorded = latestByKey.get(banKey(row));
                  const info = recorded?.action === "ban" && (row.time == null || Number(recorded.created_at) >= row.time) ? recorded : undefined;
                  const reason = typeof info?.reason === "string" && info.reason.trim() ? info.reason : support.isPending || latest.isFetching ? "读取原因…" : !canRecordReason ? "原因见操作记录" : latest.isError ? "原因暂无法读取" : "未记录原因";
                  return <tr role="row" key={banKey(row)} className="blacklist-entry">
                    <td role="cell" className="blacklist-cell--id"><strong className="blacklist-id">{row.id}</strong></td>
                    <td role="cell" className="blacklist-cell--scope"><Badge variant="warn">{SCOPES[row.scope]}</Badge>
                      {row.groupId != null ? <p className="mt-1 text-xs text-muted-foreground tabular-nums">群 {row.groupId}</p> : null}
                    </td>
                    <td role="cell" className="blacklist-cell--reason">{reason}</td>
                    <td role="cell" className="blacklist-cell--operator">{operatorLabel(info?.operator ?? row.operator)}</td>
                    <td role="cell" className="blacklist-cell--time"><BlacklistTime value={info?.created_at ?? row.time} /></td>
                    <td role="cell" className="blacklist-cell--actions">
                      <div className="blacklist-actions">
                        <Button type="button" variant="ghost" size="sm" icon={History}
                          onClick={() => filter({ tab: "audit", q: String(row.id) })}>记录</Button>
                        <Button type="button" variant="outline" size="sm" onClick={() => openRemove(row)}>解禁</Button>
                      </div>
                    </td>
                  </tr>;
                })}
              </BlacklistTable>
              {rows.length ? pagination(rows.length, shownRows.length) : null}
            </StateBlock>
            {!rows.length && !users.isPending && !groups.isPending && !activeUnavailable && (q.trim() || scope !== "all") ? (
              <Button size="sm" variant="outline" onClick={clearFilters}>清除筛选</Button>
            ) : null}
            {shownRows.length ? <p className="text-xs text-muted-foreground">原因及完整历史见操作记录；旧记录缺失的字段显示为未记录</p> : null}
          </CardContent>
        </Card>
      </> : null}

      {tab === "plugins" ? <>

        <Card className="shadow-none">
          <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-[var(--blacklist-divider)] p-3">
            <CardTitle withIcon><PanelTitleIcon icon={Blocks} />插件用户限制</CardTitle>
            {governance.data && !governance.isError ? <span className="text-xs tabular-nums text-muted-foreground">{pluginRows.length} 条</span> : null}
          </CardHeader>
          <CardContent className="space-y-3 p-3">
            <p className="text-xs text-muted-foreground">仅限制所选插件，号主除外；与全局/群封禁独立，不记录在黑名单审计中</p>
            <StateBlock loading={pluginList.isPending || (!!plugin && governance.isPending)} error={pluginList.error || governance.error}
              empty={!plugin || !pluginRows.length} emptyText={!plugin ? "先选择插件" : q.trim() ? "没有匹配的 QQ" : "该插件暂无用户限制"}>
              <BlacklistTable label="插件限制" variant="plugin" columns={["id", "actions"]}>
                {shownPluginRows.map(id => <tr role="row" key={id} className="blacklist-entry">
                  <td role="cell" className="blacklist-cell--id"><strong className="blacklist-id">{id}</strong></td>
                  <td role="cell" className="blacklist-cell--actions"><div className="blacklist-actions"><Button variant="outline" size="sm" onClick={() => openRemove({ scope: "plugin", id })}>解除限制</Button></div></td>
                </tr>)}
              </BlacklistTable>
              {pluginRows.length ? pagination(pluginRows.length, shownPluginRows.length) : null}
            </StateBlock>
            {plugin && governance.data && !pluginList.isError && !governance.isError && !pluginRows.length && q.trim() ? (
              <Button size="sm" variant="outline" onClick={clearFilters}>清除筛选</Button>
            ) : null}
          </CardContent>
        </Card>
      </> : null}

      {tab === "audit" ? <>

        <Card className="shadow-none">
          <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-[var(--blacklist-divider)] p-3">
            <CardTitle withIcon><PanelTitleIcon icon={History} />操作记录</CardTitle>
            {audit.data && auditSupported && auditQuery === q.trim() ? <span className="text-xs text-muted-foreground">{audit.data.total} 条</span> : null}
          </CardHeader>
          <CardContent className="space-y-3 p-3">
            <StateBlock loading={auditQuery !== q.trim() || audit.isPending} error={audit.error}
              empty={auditSupported && !auditRows.length} emptyText={q ? "没有匹配的操作记录" : "暂无操作记录"}>
              {!auditSupported ? <p role="alert" className="text-sm text-destructive">当前 Bot 不支持跨页搜索，请更新 Bot 后再搜索；清空搜索可浏览历史</p> :
              <>
                <BlacklistTable label="黑名单审计" variant="audit" columns={["id", "scope", "action", "reason", "operator", "time"]}>
                  {auditRows.map((row, index) => <tr role="row" key={String(row.id ?? index)} className="blacklist-entry">
                    <td role="cell" className="blacklist-cell--id"><strong className="blacklist-id">{String(row.target_id ?? "—")}</strong></td>
                    <td role="cell" className="blacklist-cell--scope">
                      <Badge variant="neutral">{SCOPES[row.target_type as Scope] ?? String(row.target_type ?? "—")}</Badge>
                      {row.target_type === "group_user" && row.group_id != null ? <p className="mt-1 text-xs text-muted-foreground tabular-nums">群 {String(row.group_id)}</p> : null}
                    </td>
                    <td role="cell" className="blacklist-cell--action">
                      <Badge variant={row.action === "ban" ? "warn" : "success"}>{row.action === "ban" ? "拉黑" : row.action === "unban" ? "解禁" : String(row.action ?? "—")}</Badge>
                    </td>
                    <td role="cell" className="blacklist-cell--reason">{typeof row.reason === "string" && row.reason.trim() ? row.reason : "未记录原因"}</td>
                    <td role="cell" className="blacklist-cell--operator">{operatorLabel(row.operator)}</td>
                    <td role="cell" className="blacklist-cell--time"><BlacklistTime value={row.created_at} /></td>
                  </tr>)}
                </BlacklistTable>
                {auditRows.length ? pagination(audit.data?.total ?? 0, auditRows.length) : null}
              </>}
            </StateBlock>
            {q.trim() && auditQuery === q.trim() && audit.data && !audit.isError && auditSupported && !auditRows.length ? (
              <Button size="sm" variant="outline" onClick={clearFilters}>清除筛选</Button>
            ) : null}
          </CardContent>
        </Card>
      </> : null}

      {tab === "rules" ? <Card className="shadow-none">
        <CardContent className="divide-y divide-[var(--blacklist-divider)] p-3">
          <div data-config-field="enable_kick_ban" className="flex items-center gap-3 py-3">
            <Shield className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold">被踢出群时自动拉黑</h3>
              <p className="mt-1 text-xs text-muted-foreground">牛牛欢迎插件处理被踢事件，同时封禁群聊和执行踢出的用户</p>
              {greeting.isError ? <p role="alert" className="mt-1 text-xs text-destructive">无法读取规则</p> : !greeting.isPending && !kickField ? <p className="mt-1 text-xs text-muted-foreground">当前 Bot 不提供此配置</p> : null}
              {saveRule.isError ? <p role="alert" className="mt-1 text-xs text-destructive">保存失败，规则未确认生效</p> : null}
            </div>
            {kickField ? <Switch aria-label="被踢出群时自动拉黑" checked={fieldModel(kickField) === "true"}
              disabled={Boolean(kickField.readonly) || greeting.isError || saveRule.isPending} onCheckedChange={value => saveRule.mutate(value)} /> :
              <Badge variant="neutral">{greeting.isPending ? "读取中" : "未知"}</Badge>}
          </div>
          <div className="flex items-start gap-3 py-3">
            <Users className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold">持续辱骂自动群内拉黑</h3>
              <p className="mt-1 text-xs text-muted-foreground">对牛牛的攻击在 24 小时内两次触发静默后，自动限制用户在该群的触发权限；不是全局用户封禁</p>
            </div>
            <Badge variant="neutral">内置规则</Badge>
          </div>
        </CardContent>
      </Card> : null}

      </div>

      <Dialog open={editing != null} onOpenChange={open => { if (!open && !change.isPending) setEditing(null); }}>
        <DialogContent hideClose={change.isPending} className="max-w-[30rem]">
          {editing ? <>
            <DialogHeader>
              <DialogTitle>{editing.action === "ban" ? editing.scope === "plugin" ? "添加插件限制" : "添加封禁" : editing.scope === "plugin" ? "解除插件限制" : "解除封禁"}</DialogTitle>
              <DialogDescription>{editing.scope === "plugin" ? "仅影响所选插件" : editing.action === "unban" ? "不会删除其他配置或不同范围的限制" : "请选择正确范围；全局用户封禁影响所有群及私聊"}</DialogDescription>
            </DialogHeader>
            <div className="min-h-0 space-y-3 overflow-auto">
              {editing.scope !== "plugin" && editing.action === "ban" ? <ScopeSelect value={editing.scope} onChange={value => setEditing({ ...editing, scope: value as Scope })} /> : null}
              {editing.scope === "plugin" ? <p className="text-sm text-muted-foreground">插件：{pluginOptions.find(item => item.value === editing.plugin)?.label ?? editing.plugin}</p> : null}
              {editing.scope === "group_user" ? <label className="grid gap-1.5 text-sm">群号<Input aria-label="群号" inputMode="numeric" value={editing.group} readOnly={editing.action === "unban"} onChange={event => setEditing({ ...editing, group: event.target.value })} /></label> : null}
              <label className="grid gap-1.5 text-sm">{editing.scope === "group" ? "群号" : "QQ 号"}
                <Input aria-label={editing.scope === "group" ? "群号" : "QQ 号"} inputMode="numeric" autoComplete="off" value={editing.id}
                  readOnly={editing.action === "unban"} onChange={event => setEditing({ ...editing, id: event.target.value })} />
              </label>
              {editing.scope !== "plugin" ? canRecordReason ? <label className="grid gap-1.5 text-sm">原因（可选）
                <Textarea aria-label="操作原因" rows={3} maxLength={200} value={editing.reason} placeholder="记录此次操作原因"
                  onChange={event => setEditing({ ...editing, reason: event.target.value })} />
              </label> : <p className="text-xs text-muted-foreground">当前 Bot 未确认支持自定义原因；操作仍按原有方式记录</p> : null}
              {change.isError ? <p role="alert" className="text-sm text-destructive [overflow-wrap:anywhere]">{axiosErrorDetail(change.error)}</p> : null}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={change.isPending} onClick={() => setEditing(null)}>取消</Button>
              <Button type="button" variant={editing.action === "ban" ? "destructive" : "default"} disabled={change.isPending}
                onClick={() => change.mutate(editing)}>{change.isPending ? "处理中…" : editing.action === "ban" ? "确认添加" : "确认解除"}</Button>
            </DialogFooter>
          </> : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
