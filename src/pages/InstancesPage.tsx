import { queryKeys } from "@/api/queryKeys";
import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { deleteBotConfig, fetchInstances, fetchPlugins } from "@/api/fullConsole";
import type { BotConfigPublic, InstancesData, PluginRow } from "@/api/pallasTypes";
import { accountHasNonebotBot } from "@/utils/botConnection";
import QQAccountAvatar from "@/components/QQAccountAvatar";
import { formatDisabledPluginIds } from "@/utils/pluginDisplay";
import { slicePage } from "@/utils/paginate";
import BotConfigModal from "@/components/BotConfigModal";
import ConsoleDeleteConfirmModal from "@/components/ConsoleDeleteConfirmModal";
import ConsolePagerBar from "@/components/ConsolePagerBar";
import ChromeStatusFilter, {
  type ChromeStatusFilterOption,
} from "@/components/ChromeStatusFilter";
import ChromeTools, { CHROME_SEARCH_INPUT } from "@/components/ChromeTools";
import PageMasthead from "@/components/PageMasthead";
import OneBotAccessGuidance from "@/components/OneBotAccessGuidance";
import PanelHdCollapseCaret from "@/components/PanelHdCollapseCaret";
import PendingValue from "@/components/PendingValue";
import RefreshIconButton from "@/components/RefreshIconButton";
import StatusTone from "@/components/StatusTone";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import SearchInput from "@/components/SearchInput";
import { useBotFavorites } from "@/hooks/useBotFavorites";
import { useConsolePrefs } from "@/hooks/useConsolePrefs";
import { pushConsoleToast } from "@/utils/consoleToast";
import { PALLAS_BOT_DOC } from "@/utils/pallasExternalLinks";
import { ChevronDown, Database, Cable, ExternalLink, Settings2 } from "lucide-react";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import { cn } from "@/lib/utils";

type InstStatusFilter = "all" | "connected" | "disconnected";

const INST_STATUS_FILTER_OPTIONS: readonly ChromeStatusFilterOption<InstStatusFilter>[] = [
  { value: "all", label: "全部" },
  { value: "connected", label: "已连接" },
  { value: "disconnected", label: "未连接" },
];

const INST_PANEL = "instances-page__panel flex flex-col overflow-hidden shadow-none";
const INST_PANEL_HD =
  "panel__hd panel__hd--split inst-db-panel__hd flex-row items-start justify-between space-y-0 border-b px-4 py-3";
const INST_PANEL_HD_SIMPLE =
  "panel__hd panel__hd--split flex-row items-center justify-between space-y-0 border-b px-4 py-3";
const INST_PANEL_BD = "panel__bd px-4 pb-4 pt-3";

function parseSelfId(raw: string | undefined | null): number | null {
  const n = parseInt(String(raw ?? "").trim(), 10);
  return Number.isFinite(n) ? n : null;
}

function sortedAdminsList(admins: number[] | undefined | null): number[] {
  if (!admins?.length) return [];
  return [...admins].sort((a, b) => a - b);
}

export default function InstancesPage() {
  const prefs = useConsolePrefs();
  const { favorites, toggleFavorite } = useBotFavorites();
  const queryClient = useQueryClient();
  const forceInstancesFetch = useRef(false);
  const forcePluginsFetch = useRef(false);
  const [reloadBusy, setReloadBusy] = useState(false);
  const [expNonebot, setExpNonebot] = useState(true);
  const [expDbBots, setExpDbBots] = useState(true);
  const [dbBotSearchQ, setDbBotSearchQ] = useState("");
  const [dbBotStatusFilter, setDbBotStatusFilter] = useState<InstStatusFilter>("all");
  const [instNbPage, setInstNbPage] = useState(1);
  const [instDbPage, setInstDbPage] = useState(1);
  const [err, setErr] = useState("");
  const [selectedAccounts, setSelectedAccounts] = useState<Set<number>>(new Set());
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteErr, setDeleteErr] = useState("");
  const [editModalAccount, setEditModalAccount] = useState<number | null>(null);
  const [editModalIsInit, setEditModalIsInit] = useState(false);
  const [editModalConfig, setEditModalConfig] = useState<BotConfigPublic | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [focusAdmins, setFocusAdmins] = useState(false);

  const q = useQuery({
    queryKey: queryKeys.instances,
    queryFn: () => fetchInstances({ bypassCache: forceInstancesFetch.current }),
  });
  const pluginsQ = useQuery({
    queryKey: queryKeys.plugins,
    queryFn: () => fetchPlugins({ bypassCache: forcePluginsFetch.current }),
  });

  const data = q.data as InstancesData | undefined;
  useEffect(() => {
    const account = searchParams.get("admins");
    if (!account || !data || q.isFetching) return;
    const config = data.db_bot_configs?.find((row) => String(row.account) === account);
    if (config) {
      startEdit(config);
      setFocusAdmins(true);
    } else {
      setErr("未找到对应的 Bot 配置");
    }
    const next = new URLSearchParams(searchParams);
    next.delete("admins");
    setSearchParams(next, { replace: true });
  }, [data, q.isFetching, searchParams, setSearchParams]);
  const plugins = (pluginsQ.data ?? []) as PluginRow[];
  const pluginLoadErr = pluginsQ.error ? String(pluginsQ.error) : "";

  const botNickname = (account: number) =>
    data?.bot_profiles?.[String(account)]?.nickname?.trim() || undefined;

  const dbAccountIds = useMemo(
    () => new Set((data?.db_bot_configs ?? []).map((c) => c.account)),
    [data],
  );

  function accountInDb(account: number): boolean {
    return dbAccountIds.has(account);
  }

  function isBotConnected(account: number): boolean {
    return accountHasNonebotBot(data?.nonebot_bots, account);
  }

  const sortedNonebotBots = useMemo(() => {
    const rows = [...(data?.nonebot_bots ?? [])];
    rows.sort((a, b) => {
      const ia = parseSelfId(a.self_id);
      const ib = parseSelfId(b.self_id);
      const favA = ia != null && favorites.has(ia) ? 1 : 0;
      const favB = ib != null && favorites.has(ib) ? 1 : 0;
      if (favA !== favB) return favB - favA;
      // 消息框架列表本身均为已连接；无独立「进程运行」字段，按昵称/账号收尾
      const na = (ia != null ? botNickname(ia) ?? "" : "").toLowerCase();
      const nb = (ib != null ? botNickname(ib) ?? "" : "").toLowerCase();
      const cmp = na.localeCompare(nb, "zh-CN");
      if (cmp !== 0) return cmp;
      return String(a.self_id).localeCompare(String(b.self_id), "zh-CN", { numeric: true });
    });
    return rows;
  }, [data, favorites]);

  const sortedDbBotConfigs = useMemo(() => {
    const rows = [...(data?.db_bot_configs ?? [])] as BotConfigPublic[];
    rows.sort((a, b) => {
      const fa = favorites.has(a.account) ? 1 : 0;
      const fb = favorites.has(b.account) ? 1 : 0;
      if (fa !== fb) return fb - fa;
      const ca = isBotConnected(a.account) ? 1 : 0;
      const cb = isBotConnected(b.account) ? 1 : 0;
      if (ca !== cb) return cb - ca;
      const na = (botNickname(a.account) || "").toLowerCase();
      const nb = (botNickname(b.account) || "").toLowerCase();
      const cmp = na.localeCompare(nb, "zh-CN");
      if (cmp !== 0) return cmp;
      return a.account - b.account;
    });
    return rows;
  }, [data, favorites]);

  const nonebotBotsNeedingInit = useMemo(
    () =>
      sortedNonebotBots.filter((b) => {
        const acc = parseSelfId(b.self_id);
        return acc != null && !accountInDb(acc);
      }),
    [sortedNonebotBots, dbAccountIds],
  );

  function dbBotMatchesSearch(c: BotConfigPublic, qStr: string): boolean {
    const hay = [
      String(c.account),
      botNickname(c.account) ?? "",
      ...sortedAdminsList(c.admins).map(String),
      formatDisabledPluginIds(c.disabled_plugins, plugins),
    ]
      .join(" ")
      .toLowerCase();
    return hay.includes(qStr);
  }

  const filteredDbBotConfigs = useMemo(() => {
    const qStr = dbBotSearchQ.trim().toLowerCase();
    return sortedDbBotConfigs.filter((c) => {
      if (qStr && !dbBotMatchesSearch(c, qStr)) return false;
      if (dbBotStatusFilter === "connected") return isBotConnected(c.account);
      if (dbBotStatusFilter === "disconnected") return !isBotConnected(c.account);
      return true;
    });
  }, [sortedDbBotConfigs, dbBotSearchQ, dbBotStatusFilter, plugins, data?.nonebot_bots]);

  const dbBotsConnectedCount = sortedDbBotConfigs.filter((c) => isBotConnected(c.account)).length;
  const dbBotsTotalCount = sortedDbBotConfigs.length;

  const pagedNonebotBots = useMemo(
    () => slicePage(sortedNonebotBots, instNbPage, prefs.tablePageSize),
    [sortedNonebotBots, instNbPage, prefs.tablePageSize],
  );
  const pagedDbBotConfigs = useMemo(
    () => slicePage(filteredDbBotConfigs, instDbPage, prefs.tablePageSize),
    [filteredDbBotConfigs, instDbPage, prefs.tablePageSize],
  );

  const pagedDbAccountIds = useMemo(() => pagedDbBotConfigs.map((c) => c.account), [pagedDbBotConfigs]);

  const dbCardsPageAllSelected = useMemo(
    () => pagedDbAccountIds.length > 0 && pagedDbAccountIds.every((id) => selectedAccounts.has(id)),
    [pagedDbAccountIds, selectedAccounts],
  );

  const deleteModalItems = useMemo(
    () =>
      [...selectedAccounts]
        .sort((a, b) => a - b)
        .map((acc) => ({
          key: String(acc),
          label: `${botNickname(acc) || "BOT"} · ${acc}`,
        })),
    [selectedAccounts, data],
  );

  const deleteModalWarnings = useMemo(() => {
    const connected = [...selectedAccounts]
      .sort((a, b) => a - b)
      .filter((acc) => isBotConnected(acc));
    if (!connected.length) return [];
    return [
      `其中以下账号当前仍与消息框架连接：${connected.join("、")}；删除后可能导致运行期行为异常，请确认`,
    ];
  }, [selectedAccounts, data]);

  function nonebotRowNick(selfId: string | undefined): string {
    const acc = parseSelfId(selfId);
    if (acc == null) return "";
    return botNickname(acc) ?? "";
  }

  async function reloadFromUser() {
    setReloadBusy(true);
    setErr("");
    forceInstancesFetch.current = true;
    forcePluginsFetch.current = true;
    try {
      const [instancesResult, pluginsResult] = await Promise.all([q.refetch(), pluginsQ.refetch()]);
      if (instancesResult.isError) throw instancesResult.error;
      if (pluginsResult.isError) throw pluginsResult.error;
      if (pluginsResult.data) {
        queryClient.setQueryData(queryKeys.pluginsCatalog, pluginsResult.data);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.pluginRows }),
        queryClient.invalidateQueries({ queryKey: queryKeys.homeOverview }),
      ]);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      forceInstancesFetch.current = false;
      forcePluginsFetch.current = false;
      setReloadBusy(false);
    }
  }

  function startEdit(c: BotConfigPublic) {
    setEditModalAccount(c.account);
    setEditModalIsInit(false);
    setEditModalConfig(c);
  }

  function startInit(account: number) {
    setEditModalAccount(account);
    setEditModalIsInit(true);
    setEditModalConfig(null);
  }

  function closeEditModal() {
    setFocusAdmins(false);
    setEditModalAccount(null);
    setEditModalIsInit(false);
    setEditModalConfig(null);
  }

  function setDbSelected(account: number, on: boolean) {
    setSelectedAccounts((prev) => {
      const next = new Set(prev);
      if (on) next.add(account);
      else next.delete(account);
      return next;
    });
  }

  function toggleDbSelected(account: number) {
    setDbSelected(account, !selectedAccounts.has(account));
  }

  function toggleSelectAllDbOnPage() {
    setSelectedAccounts((prev) => {
      const next = new Set(prev);
      if (dbCardsPageAllSelected) {
        for (const id of pagedDbAccountIds) next.delete(id);
      } else {
        for (const id of pagedDbAccountIds) next.add(id);
      }
      return next;
    });
  }

  function openDeleteModal() {
    if (selectedAccounts.size === 0) return;
    setDeleteErr("");
    setDeleteModalOpen(true);
  }

  function closeDeleteModal() {
    if (deleteBusy) return;
    setDeleteModalOpen(false);
    setDeleteErr("");
  }

  async function confirmDeleteSelectedDb() {
    const accounts = [...selectedAccounts].sort((a, b) => a - b);
    if (!accounts.length) return;
    setDeleteBusy(true);
    setDeleteErr("");
    try {
      for (const account of accounts) {
        await deleteBotConfig(account);
      }
      await reloadFromUser();
      setSelectedAccounts(new Set());
      setDeleteModalOpen(false);
      if (editModalAccount != null && accounts.includes(editModalAccount)) {
        closeEditModal();
      }
      pushConsoleToast(`已删除 ${accounts.length} 个账号配置`, "warn");
    } catch (e) {
      setDeleteErr(e instanceof Error ? e.message : String(e));
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="instances-page console-hub-page page-viewport">
      {err ? <div className="alert alert--err">{err}</div> : null}

      <PageMasthead
        title="数据库实例"
        responsiveActions
        actions={
          q.isLoading && !data ? (
            <RefreshIconButton busy label="刷新" showLabel disabled />
          ) : data ? (
            <RefreshIconButton
              busy={reloadBusy}
              label="刷新"
              showLabel
              onClick={() => void reloadFromUser()}
            />
          ) : null
        }
      />

      {q.isLoading && !data ? (
        <>
          <ChromeTools wrapOnNarrow>
            <SearchInput
              className="min-w-[8rem] flex-1"
              inputClassName={CHROME_SEARCH_INPUT}
              placeholder="账号、昵称、管理员、插件"
              aria-label="搜索账号"
              disabled
              value=""
              onValueChange={() => {}}
            />
            <ChromeStatusFilter
              value={dbBotStatusFilter}
              onValueChange={setDbBotStatusFilter}
              options={INST_STATUS_FILTER_OPTIONS}
              disabled
            />
          </ChromeTools>
          <div className="page-viewport__body">
          <Card className={cn(INST_PANEL, "inst-db-panel")}>
            <CardHeader className={INST_PANEL_HD}>
              <CardTitle className="panel__title flex flex-wrap items-center gap-1.5">
                <PanelTitleIcon icon={Database} />
                数据库中的实例
              </CardTitle>
              <div className="inst-db-panel__hd-side">
                <span className="inst-db-stat muted">
                  已连接 <PendingValue pending /> · 共 <PendingValue pending /> 个账号
                </span>
              </div>
            </CardHeader>
            <CardContent className={INST_PANEL_BD}>
              <ConsoleBlockSkeleton lines={5} label="加载实例列表" />
            </CardContent>
          </Card>
          </div>
        </>
      ) : data ? (
        <>
          <ChromeTools wrapOnNarrow>
            <SearchInput
              className="min-w-[8rem] flex-1"
              inputClassName={CHROME_SEARCH_INPUT}
              placeholder="账号、昵称、管理员、插件"
              aria-label="搜索账号"
              value={dbBotSearchQ}
              onValueChange={(value) => {
                setDbBotSearchQ(value);
                setInstDbPage(1);
              }}
            />
            <ChromeStatusFilter
              value={dbBotStatusFilter}
              onValueChange={(v) => {
                setDbBotStatusFilter(v);
                setInstDbPage(1);
              }}
              options={INST_STATUS_FILTER_OPTIONS}
            />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0 gap-1"
                  disabled={deleteBusy || filteredDbBotConfigs.length === 0}
                  aria-label="批量操作"
                >
                  {deleteBusy
                    ? "处理中…"
                    : selectedAccounts.size ? `已选 ${selectedAccounts.size} 个` : "批量操作"}
                  <ChevronDown className="size-3.5 opacity-70" aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-0 w-max">
                <DropdownMenuItem
                  disabled={pagedDbAccountIds.length === 0}
                  onSelect={() => toggleSelectAllDbOnPage()}
                >
                  {dbCardsPageAllSelected ? "取消全选本页" : "全选本页"}
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={selectedAccounts.size === 0}
                  onSelect={() => setSelectedAccounts(new Set())}
                >
                  清除选择
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  disabled={selectedAccounts.size === 0 || deleteBusy}
                  onSelect={() => openDeleteModal()}
                >
                  删除所选账号配置
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </ChromeTools>
          <div className="page-viewport__body">

          <Card className={cn(INST_PANEL, "inst-db-panel")}>
            <CardHeader className={INST_PANEL_HD}>
              <CardTitle className="panel__title flex flex-wrap items-center gap-1.5">
                <PanelTitleIcon icon={Database} />
                数据库中的实例
                <PanelHdCollapseCaret
                  expanded={expDbBots}
                  label="数据库中的实例"
                  onToggle={() => setExpDbBots((v) => !v)}
                />
              </CardTitle>
              <div className="inst-db-panel__hd-side">
                <span className="inst-db-stat muted tabular-nums">
                  {filteredDbBotConfigs.length < dbBotsTotalCount && `匹配 ${filteredDbBotConfigs.length} · `}
                  已连接 <strong className="inst-db-stat__num">{dbBotsConnectedCount}</strong> · 共 {dbBotsTotalCount} 个账号
                </span>
              </div>
            </CardHeader>
            {expDbBots ? (
              <CardContent className={INST_PANEL_BD}>
                {pluginLoadErr ? (
                  <p className="muted" style={{ margin: "0 0 10px" }}>
                    插件列表加载失败，禁用插件勾选不可用：{pluginLoadErr}
                  </p>
                ) : null}
                {!filteredDbBotConfigs.length && sortedDbBotConfigs.length ? (
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <span role="status" className="muted">没有匹配的账号</span>
                    <Button type="button" variant="outline" size="sm" onClick={() => {
                      setDbBotSearchQ("");
                      setDbBotStatusFilter("all");
                      setInstDbPage(1);
                    }}>重置筛选</Button>
                  </div>
                ) : !filteredDbBotConfigs.length && nonebotBotsNeedingInit.length ? (
                  <p className="muted" style={{ margin: "0 0 10px" }}>
                    暂无账号配置，请在下方「消息框架」中为已连接的账号选择「初始化配置」
                  </p>
                ) : !filteredDbBotConfigs.length ? (
                  <p className="muted" style={{ margin: "0 0 10px" }}>
                    数据库中暂无 Bot 配置记录
                  </p>
                ) : null}

                <div className="data-card-grid data-card-grid--bots">
                    {pagedDbBotConfigs.map((c) => (
                      <div
                        key={`card-${c.account}`}
                        className={cn(
                          "data-summary-card data-summary-card--kv data-summary-card--bot cursor-pointer",
                          selectedAccounts.has(c.account) && "data-summary-card--selected",
                        )}
                        onClick={(e) => {
                          if ((e.target as HTMLElement).closest('button, a, input, [role="checkbox"], [role="button"]')) return;
                          if (window.getSelection()?.toString()) return;
                          toggleDbSelected(c.account);
                        }}
                      >
                        <div className="data-summary-card__head data-summary-card__head--bot">
                          <Checkbox
                            checked={selectedAccounts.has(c.account)}
                            aria-label={`选择账号 ${c.account}`}
                            onCheckedChange={() => toggleDbSelected(c.account)}
                          />
                          <div className="data-summary-card__avatar">
                            <QQAccountAvatar
                              account={c.account}
                              alt=""
                              width={40}
                              height={40}
                            />
                          </div>
                          <div className="data-summary-card__head-main">
                            <div className="data-summary-card__title-line">
                              <div className="data-summary-card__primary">
                                <button
                                  type="button"
                                  className="data-summary-card__title-link"
                                  title="编辑账号配置"
                                  onClick={() => startEdit(c)}
                                >
                                  {botNickname(c.account) || "BOT"}
                                </button>
                              </div>
                              <button
                                type="button"
                                className="data-card-fav-star"
                                aria-pressed={favorites.has(c.account)}
                                title={favorites.has(c.account) ? "取消收藏" : "收藏"}
                                aria-label={`${favorites.has(c.account) ? "取消收藏" : "收藏"}账号 ${c.account}`}
                                onClick={() => toggleFavorite(c.account)}
                              >
                                ★
                              </button>
                              <StatusTone
                                size="compact"
                                presentation="outline"
                                className="data-summary-card__title-status"
                                ok={isBotConnected(c.account)}
                                pendingLabel="探测中"
                                okLabel="已连接"
                                offLabel="未连接"
                              />
                            </div>
                            <div className="data-summary-card__secondary muted">{c.account}</div>
                          </div>
                        </div>
                        <div className="data-summary-card__body">
                          <div className="data-summary-card__row">
                            <span className="data-summary-card__label">复读失败屏蔽</span>
                            <span className="data-summary-card__val">
                              {c.security ? "开启" : "关闭"}
                            </span>
                          </div>
                          <div className="data-summary-card__row">
                            <span className="data-summary-card__label">自动同意好友</span>
                            <span className="data-summary-card__val">
                              {c.auto_accept_friend ? "开启" : "关闭"}
                            </span>
                          </div>
                          <div className="data-summary-card__row">
                            <span className="data-summary-card__label">自动同意入群</span>
                            <span className="data-summary-card__val">
                              {c.auto_accept_group ? "开启" : "关闭"}
                            </span>
                          </div>
                          <div className="data-summary-card__row data-summary-card__row--admins">
                            <span className="data-summary-card__label">管理员</span>
                            <span className="muted data-summary-card__admins-text">
                              {!sortedAdminsList(c.admins).length ? (
                                "—"
                              ) : (
                                <span className="inst-db-admins-wrap inst-db-admins-wrap--card">
                                  {sortedAdminsList(c.admins).map((id) => (
                                    <span key={`card-${c.account}-adm-${id}`} className="inst-db-admin-item">
                                      {id}
                                    </span>
                                  ))}
                                </span>
                              )}
                            </span>
                          </div>
                          <div className="data-summary-card__plugins">
                            <span className="data-summary-card__plugins-label">禁用插件</span>
                            {c.disabled_plugins?.length
                              ? formatDisabledPluginIds(c.disabled_plugins, plugins)
                              : "无"}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                {filteredDbBotConfigs.length > 0 ? (
                  <ConsolePagerBar
                    page={instDbPage}
                    pageSize={prefs.tablePageSize}
                    total={filteredDbBotConfigs.length}
                    onPageChange={setInstDbPage}
                    onPageSizeChange={prefs.setTablePageSize}
                  />
                ) : null}
              </CardContent>
            ) : null}
          </Card>

          <Card className={INST_PANEL}>
            <CardHeader className={INST_PANEL_HD_SIMPLE}>
              <CardTitle className="panel__title flex flex-wrap items-center gap-1.5">
                <PanelTitleIcon icon={Cable} />
                消息框架
                <PanelHdCollapseCaret
                  expanded={expNonebot}
                  label="消息框架"
                  onToggle={() => setExpNonebot((v) => !v)}
                />
              </CardTitle>
            </CardHeader>
            {expNonebot ? (
              <CardContent className={INST_PANEL_BD}>
                {nonebotBotsNeedingInit.length ? (
                  <p className="muted" style={{ margin: "0 0 10px" }}>
                    {nonebotBotsNeedingInit.length} 个已连接账号尚未入库，初始化时可添加号主
                  </p>
                ) : null}
                {!sortedNonebotBots.length ? (
                  <div className="space-y-2">
                    <p className="muted" role="status">暂无在线连接</p>
                    <OneBotAccessGuidance />
                    <Button asChild variant="outline" size="sm">
                      <a href={PALLAS_BOT_DOC.connectQq} target="_blank" rel="noopener noreferrer">
                        连接指南 <ExternalLink aria-hidden />
                      </a>
                    </Button>
                  </div>
                ) : (
                <div className="table-wrap">
                  <table className="data console-data-table console-card-table">
                    <thead>
                      <tr>
                        <th>昵称</th>
                        <th>账号</th>
                        <th>适配器</th>
                        <th>连接键</th>
                        <th>配置状态</th>
                        <th style={{ minWidth: 96, width: "1%" }}>
                          操作
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedNonebotBots.map((b, i) => {
                        const acc = parseSelfId(b.self_id);
                        return (
                          <tr key={b.connection_key || `${b.self_id}-${i}`}>
                            <td data-label="昵称" className="inst-account-nick">{nonebotRowNick(b.self_id) || "—"}</td>
                            <td data-label="账号">{b.self_id}</td>
                            <td data-label="适配器" className="muted">{b.adapter}</td>
                            <td data-label="连接键" className="muted">{b.connection_key}</td>
                            <td data-label="配置状态">
                              {acc != null && accountInDb(acc) ? (
                                <span>已入库</span>
                              ) : acc != null ? (
                                <span className="muted">未入库</span>
                              ) : (
                                <span className="muted">—</span>
                              )}
                            </td>
                            <td data-label="操作">
                              {acc != null && !accountInDb(acc) ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  className="inst-nonebot-init-btn"
                                  icon={Settings2}
                                  iconMotion="settings"
                                  onClick={() => startInit(acc)}
                                >
                                  初始化配置
                                </Button>
                              ) : (
                                <span className="muted">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                )}
                {sortedNonebotBots.length > 0 ? (
                  <ConsolePagerBar
                    page={instNbPage}
                    pageSize={prefs.tablePageSize}
                    total={sortedNonebotBots.length}
                    onPageChange={setInstNbPage}
                    onPageSizeChange={prefs.setTablePageSize}
                  />
                ) : null}
              </CardContent>
            ) : null}
          </Card>
          </div>
        </>
      ) : (
        <Card className={INST_PANEL}>
          <CardContent className={INST_PANEL_BD}>
            <p className="muted mb-3">实例数据未加载，可尝试重新拉取</p>
            <RefreshIconButton busy={reloadBusy} label="重新加载" showLabel onClick={reloadFromUser} />
          </CardContent>
        </Card>
      )}

      <BotConfigModal
        account={editModalAccount}
        isInit={editModalIsInit}
        focusAdmins={focusAdmins}
        botNickname={editModalAccount != null ? botNickname(editModalAccount) : undefined}
        initialConfig={editModalConfig}
        plugins={plugins}
        onClose={closeEditModal}
        onSaved={() => void reloadFromUser()}
      />

      <ConsoleDeleteConfirmModal
        open={deleteModalOpen}
        title="删除账号"
        subtitle={`将删除 ${selectedAccounts.size} 个账号及其配置，无法撤销`}
        items={deleteModalItems}
        warnings={deleteModalWarnings}
        busy={deleteBusy}
        error={deleteErr}
        titleId="inst-delete-modal-title"
        onClose={closeDeleteModal}
        onConfirm={() => void confirmDeleteSelectedDb()}
      />
    </div>
  );
}
