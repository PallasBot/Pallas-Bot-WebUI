import { formatLocalDateTime } from "@/utils/localDateTime";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { axiosErrorDetail } from "@/api/http";
import {
  deleteGroupConfig,
  deleteUserConfig,
  fetchDbHealth,
  fetchDbOverview,
  fetchDbStorage,
  fetchDbTableRows,
  fetchDbTables,
  fetchGroupConfigs,
  fetchPlugins,
  fetchUserConfigs,
  postMongoAggregate,
} from "@/api/fullConsole";
import type {
  DbHealthData,
  DbHealthStatus,
  GroupConfigPublic,
  UserConfigPublic,
} from "@/api/pallasTypes";
import { formatDisabledPluginIds } from "@/utils/pluginDisplay";
import { slicePage } from "@/utils/paginate";
import { rouletteModeLabel } from "@/utils/rouletteMode";
import ChromeField, { ChromeOptionLabel } from "@/components/ChromeField";
import ChromeTools, { CHROME_SEARCH_INPUT, CHROME_SELECT_TRIGGER, CHROME_TOOLS_TRAILING } from "@/components/ChromeTools";
import ConsolePagerBar from "@/components/ConsolePagerBar";
import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import ConsoleDeleteConfirmModal from "@/components/ConsoleDeleteConfirmModal";
import ConsoleTableEdit from "@/components/ConsoleTableEdit";
import DatabaseBackendPanel from "@/components/DatabaseBackendPanel";
import DatabaseMigratePanel from "@/components/DatabaseMigratePanel";
import { buildStorageRows, isMongoOverview, isSqlOverview, normalizeStorageBackend } from "@/features/databaseStorage/storageModel";
import { StorageSize, StorageUsageSummary } from "@/features/databaseStorage/StorageUsageDisplay";
import DatabaseLifecyclePanel from "@/features/databaseLifecycle/DatabaseLifecyclePanel";
import NoticeDot from "@/components/NoticeDot";
import PageMasthead from "@/components/PageMasthead";
import RefreshIconButton from "@/components/RefreshIconButton";
import GroupSocialConfigModal from "@/components/social/GroupSocialConfigModal";
import { Button } from "@/components/ui/button";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Combobox } from "@/components/ui/combobox";
import SearchInput from "@/components/SearchInput";
import { Input } from "@/components/ui/input";
import { NativeTextarea } from "@/components/ui/textarea";
import { useConsolePrefs } from "@/hooks/useConsolePrefs";
import { DATABASE_LIFECYCLE_NOTICE } from "@/config/navigationNotices";
import { Archive, ArrowRightLeft, Code2, ChevronDown, Database, DatabaseZap, Eye, Play, ShieldBan, Table2, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import { cn } from "@/lib/utils";
import { preserveShellMainScroll } from "@/utils/preserveShellScroll";
import { isNavigationNoticeUnseen, markNavigationNoticeSeen } from "@/utils/navigationNotice";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const BROWSE_ID_KEYS = ["account", "group_id", "user_id", "target_id", "id"] as const;
const BROWSE_SUMMARY_MAX_COLS = 4;
const BROWSE_CELL_MAX_CHARS = 36;
const BLACKLIST_AUDIT_COLUMN_LABELS: Record<string, string> = {
  target_type: "对象",
  target_id: "目标",
  group_id: "群号",
  action: "动作",
  operator: "操作者",
  reason: "原因",
  created_at: "时间",
};
const BLACKLIST_AUDIT_TARGET_LABELS: Record<string, string> = {
  user: "全局用户",
  group: "群",
  group_user: "群内用户",
};
const BLACKLIST_AUDIT_ACTION_LABELS: Record<string, string> = {
  ban: "拉黑",
  unban: "解禁",
};

function isBrowseScalar(value: unknown): boolean {
  return value == null || ["string", "number", "boolean"].includes(typeof value);
}

function browseRowIdLabel(row: Record<string, unknown>): string {
  for (const key of BROWSE_ID_KEYS) {
    if (key in row && row[key] != null) return `${key}=${String(row[key])}`;
  }
  return "行详情";
}

function browseSummaryColumns(rows: Record<string, unknown>[], table = ""): string[] {
  if (!rows.length) return [];
  const keys = Object.keys(rows[0] ?? {});
  const preferredKeys =
    table === "blacklist_audit" ? Object.keys(BLACKLIST_AUDIT_COLUMN_LABELS) : BROWSE_ID_KEYS;
  const preferred = preferredKeys.filter((k) => keys.includes(k));
  const preferredSet = new Set(preferred);
  const scalars = keys.filter(
    (k) =>
      !preferredSet.has(k) &&
      rows.every((r) => isBrowseScalar(r[k])),
  );
  const maxColumns =
    table === "blacklist_audit" ? Object.keys(BLACKLIST_AUDIT_COLUMN_LABELS).length : BROWSE_SUMMARY_MAX_COLS;
  return [...preferred, ...scalars].slice(0, maxColumns);
}

function storageTableLabel(table: string): string {
  if (table === "blacklist_audit") return "黑名单审计";
  if (table === "blacklist") return "复读屏蔽回复";
  return table;
}

function browseColumnLabel(table: string, column: string): string {
  return table === "blacklist_audit" ? BLACKLIST_AUDIT_COLUMN_LABELS[column] ?? column : column;
}

function formatBrowseCell(value: unknown, table = "", column = ""): string {
  if (table === "blacklist_audit") {
    if (column === "target_type") {
      return BLACKLIST_AUDIT_TARGET_LABELS[String(value)] ?? String(value || "—");
    }
    if (column === "action") {
      return BLACKLIST_AUDIT_ACTION_LABELS[String(value)] ?? String(value || "—");
    }
    if (column === "operator") return formatBanOperator(typeof value === "string" ? value : undefined);
    if (column === "created_at") return formatBanTime(typeof value === "number" ? value : undefined);
  }
  if (value == null) return "—";
  if (typeof value === "boolean") return value ? "是" : "否";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") {
    const text = value.trim() || "—";
    return text.length > BROWSE_CELL_MAX_CHARS
      ? `${text.slice(0, BROWSE_CELL_MAX_CHARS)}…`
      : text;
  }
  if (Array.isArray(value)) return `数组(${value.length})`;
  if (typeof value === "object") return `对象(${Object.keys(value).length})`;
  return String(value);
}

function formatBanOperator(operator?: string): string {
  const value = operator?.trim();
  if (!value) return "—";
  if (value === "webui") return "WebUI";
  if (value === "system:kick_me") return "系统（被踢）";
  if (value === "system:rage") return "系统（脏话自动拉黑）";
  if (value.startsWith("u:")) return `QQ ${value.slice(2)}`;
  return value;
}

function formatBanTime(timestamp?: number): string {
  if (typeof timestamp !== "number" || !Number.isFinite(timestamp) || timestamp <= 0) return "—";
  const date = new Date(timestamp * 1000);
  return Number.isNaN(date.getTime()) ? "—" : formatLocalDateTime(date);
}

function formatBrowseRowJson(row: Record<string, unknown>): string {
  try {
    return JSON.stringify(row, null, 2);
  } catch {
    return String(row);
  }
}

const CONFIG_LIST_LIMIT = 10_000;
const nf = new Intl.NumberFormat("zh-CN");

const DB_PANEL = "database-page__panel flex flex-col overflow-hidden shadow-none";
const DB_PANEL_HD =
  "panel__hd panel__hd--split flex-row items-start justify-between space-y-0 border-b px-4 py-3";
const DB_PANEL_BD = "panel__bd px-4 pb-4 pt-3";

type DbSectionId = "backend" | "group" | "user" | "lifecycle" | "tables" | "aggregate";

const SECTION_META: Record<
  DbSectionId,
  { label: string; icon: LucideIcon; panelId: string }
> = {
  backend: { label: "切库与迁移", icon: Database, panelId: "db-backend-config" },
  group: { label: "群配置", icon: Users, panelId: "db-group-configs" },
  user: { label: "好友配置", icon: Users, panelId: "db-user-configs" },
  lifecycle: { label: "保留与清理", icon: DatabaseZap, panelId: "db-lifecycle" },
  tables: { label: "存储与浏览", icon: Table2, panelId: "db-tables" },
  aggregate: { label: "聚合查询", icon: Code2, panelId: "db-aggregate" },
};

function listNeedle(raw: string): string {
  return raw.trim().toLowerCase();
}

function rowMatchesNeedle(
  needle: string,
  parts: Array<string | number | null | undefined | boolean>,
): boolean {
  if (!needle) return true;
  return parts.some((p) => String(p ?? "").toLowerCase().includes(needle));
}

function sectionFromHash(hash: string): DbSectionId | null {
  const id = hash.replace(/^#/, "").trim();
  if (id === "db-backend-config") return "backend";
  if (id === "db-group-configs") return "group";
  if (id === "db-user-configs") return "user";
  if (id === "db-lifecycle") return "lifecycle";
  if (id === "db-tables") return "tables";
  if (id === "db-aggregate") return "aggregate";
  return null;
}

function healthBadgeVariant(status: DbHealthStatus | undefined): BadgeProps["variant"] {
  if (status === "healthy") return "success";
  if (status === "degraded") return "warn";
  if (status === "unhealthy") return "danger";
  return "neutral";
}

function healthStatusLabel(status: DbHealthStatus | undefined): string {
  if (status === "healthy") return "正常";
  if (status === "degraded") return "降级";
  if (status === "unhealthy") return "异常";
  return "未知";
}

function formatPoolUtil(health: DbHealthData | null | undefined): string {
  const util = health?.pool?.utilization;
  if (typeof util !== "number" || Number.isNaN(util)) return "—";
  return `${Math.round(util * 100)}%`;
}

export default function DatabasePage() {
  const prefs = useConsolePrefs();
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [dbRefreshBusy, setDbRefreshBusy] = useState(false);
  const [section, setSection] = useState<DbSectionId>(() => sectionFromHash(location.hash) ?? "tables");
  const [groupListQ, setGroupListQ] = useState("");
  const [userListQ, setUserListQ] = useState("");
  const [pageGroups, setPageGroups] = useState(1);
  const [pageUsers, setPageUsers] = useState(1);
  const [groupModalId, setGroupModalId] = useState<number | null>(null);
  const [selectedGroupIds, setSelectedGroupIds] = useState<Set<number>>(() => new Set());
  const [selectedUserIds, setSelectedUserIds] = useState<Set<number>>(() => new Set());
  const [deleteTarget, setDeleteTarget] = useState<
    { kind: "group"; ids: number[] } | { kind: "user"; ids: number[] } | null
  >(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteErr, setDeleteErr] = useState("");
  const [collection, setCollection] = useState("");
  const [pipelineText, setPipelineText] = useState('[\n  { "$limit": 20 }\n]');
  const [aggResult, setAggResult] = useState("");
  const [aggLoading, setAggLoading] = useState(false);
  const [browseTable, setBrowseTable] = useState("");
  const [browsePage, setBrowsePage] = useState(1);
  const [storageSearch, setStorageSearch] = useState("");
  const [browseDraft, setBrowseDraft] = useState("");
  const [browseQuery, setBrowseQuery] = useState("");
  const [detailSearch, setDetailSearch] = useState("");
  const [browseDetail, setBrowseDetail] = useState<Record<string, unknown> | null>(null);

  const overviewQ = useQuery({ queryKey: ["db-overview"], queryFn: fetchDbOverview });
  const healthQ = useQuery({
    queryKey: ["db-health"],
    queryFn: fetchDbHealth,
    refetchInterval: 15_000,
  });
  const tablesQ = useQuery({ queryKey: ["db-tables"], queryFn: fetchDbTables });
  const pluginsQ = useQuery({ queryKey: ["plugins-catalog"], queryFn: () => fetchPlugins(), enabled: section === "group" });
  const groupQ = useQuery({
    queryKey: ["group-configs"],
    queryFn: () => fetchGroupConfigs(CONFIG_LIST_LIMIT),
    enabled: section === "group",
  });
  const userQ = useQuery({
    queryKey: ["user-configs"],
    queryFn: () => fetchUserConfigs(CONFIG_LIST_LIMIT),
    enabled: section === "user",
  });

  const overview = overviewQ.data ?? null;
  const health = healthQ.data ?? null;
  const tableMeta = tablesQ.data?.tables ?? [];
  const socialConfigsBusy = section === "group" ? groupQ.isFetching : section === "user" ? userQ.isFetching : false;
  const groupConfigs = groupQ.data ?? [];
  const userConfigs = userQ.data ?? [];
  const plugins = pluginsQ.data ?? [];

  const mongoCollections = isMongoOverview(overview) ? overview.collections : [];
  const pgTables = isSqlOverview(overview) ? overview.tables : [];
  const showAggregate = isMongoOverview(overview);

  const activeSection = section === "aggregate" && !showAggregate ? "tables" : section;
  const activeMeta = SECTION_META[activeSection];
  const lifecycleNoticeUnseen =
    activeSection !== "lifecycle" &&
    isNavigationNoticeUnseen(DATABASE_LIFECYCLE_NOTICE.key, DATABASE_LIFECYCLE_NOTICE.revision);

  useEffect(() => {
    if (activeSection === "lifecycle") {
      markNavigationNoticeSeen(DATABASE_LIFECYCLE_NOTICE.key, DATABASE_LIFECYCLE_NOTICE.revision);
    }
  }, [activeSection]);

  const backendName = overview?.backend || health?.backend;
  const backendLabel = backendName === "postgres" || backendName === "postgresql" ? "PostgreSQL"
    : backendName === "mongodb" ? "MongoDB"
    : backendName === "sqlite" ? "SQLite"
    : backendName || (overviewQ.isError ? "未能读取" : "读取中…");
  const backendNote = overview && "note" in overview ? overview.note : null;
  const poolUtil = formatPoolUtil(health);
  const estimatesIncluded = mongoCollections.some((item) => item.count_estimated);
  const backupTo = { pathname: "/database/backups" };
  const backupReturnState = { databaseReturn: { search: location.search, hash: location.hash } };
  const totalDocuments = isMongoOverview(overview)
    ? overview.collections.reduce((s, c) => s + (c.count ?? 0), 0)
    : null;
  const totalRows = isSqlOverview(overview)
    ? overview.tables.reduce((s, t) => s + (t.count ?? 0), 0)
    : null;
  const estimatedRows = pgTables.some((item) => item.count_estimated);
  const storageBackend = normalizeStorageBackend(backendName);
  const storageQ = useQuery({
    queryKey: ["db-storage", storageBackend],
    queryFn: fetchDbStorage,
    enabled: Boolean(storageBackend),
    staleTime: 60_000,
    retry: false,
  });
  const storage = storageQ.data?.backend === storageBackend ? storageQ.data ?? null : null;
  const storageUnsupported = isAxiosError(storageQ.error) && storageQ.error.response?.status === 404;
  const storageRows = buildStorageRows(overview, tableMeta, storage);
  const filteredStorageRows = storageRows.filter((row) => rowMatchesNeedle(listNeedle(storageSearch), [
    row.name, storageTableLabel(row.name), row.document,
  ]));

  // Each request is keyed by the actual filter and page. Late responses cannot
  // overwrite a different table or query after users switch views.
  const browseQ = useQuery({
    queryKey: ["db-table-rows", browseTable, browseQuery, browsePage, prefs.tablePageSize],
    queryFn: () => fetchDbTableRows({
      table: browseTable,
      offset: (browsePage - 1) * prefs.tablePageSize,
      limit: prefs.tablePageSize,
      ...(browseQuery && { q: browseQuery }),
    }),
    enabled: activeSection === "tables" && Boolean(browseTable),
    retry: false,
  });
  const browsePending = browseDraft.trim() !== browseQuery;
  const browseBusy = browseQ.isFetching || browsePending;
  const browseUnsupported = Boolean(browseQuery && browseQ.data && browseQ.data.query !== browseQuery);
  // Older Bot versions ignore unknown parameters; never treat their unfiltered
  // page as a server-side search result.
  const browseRows = browseUnsupported || browsePending ? null : browseQ.data ?? null;

  useEffect(() => {
    if (!browseTable || !browsePending) return;
    const timer = setTimeout(() => {
      setBrowsePage(1);
      setBrowseQuery(browseDraft.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [browseTable, browseDraft, browsePending]);

  useEffect(() => {
    if (browseRows && !browseBusy) {
      const last = Math.max(1, Math.ceil(browseRows.total / prefs.tablePageSize));
      if (browsePage > last) setBrowsePage(last);
    }
  }, [browseRows, browseBusy, browsePage, prefs.tablePageSize]);

  const sortedGroupConfigs = useMemo(
    () => [...groupConfigs].sort((a, b) => a.group_id - b.group_id),
    [groupConfigs],
  );
  const sortedUserConfigs = useMemo(
    () => [...userConfigs].sort((a, b) => a.user_id - b.user_id),
    [userConfigs],
  );

  const filteredGroupConfigs = useMemo(() => {
    const needle = listNeedle(groupListQ);
    if (!needle) return sortedGroupConfigs;
    return sortedGroupConfigs.filter((g) =>
      rowMatchesNeedle(needle, [
        g.group_id,
        rouletteModeLabel(g.roulette_mode),
        formatDisabledPluginIds(g.disabled_plugins, plugins),
      ]),
    );
  }, [groupListQ, plugins, sortedGroupConfigs]);

  const filteredUserConfigs = useMemo(() => {
    const needle = listNeedle(userListQ);
    if (!needle) return sortedUserConfigs;
    return sortedUserConfigs.filter((u) =>
      rowMatchesNeedle(needle, [
        u.user_id,
      ]),
    );
  }, [sortedUserConfigs, userListQ]);

  const pagedGroupConfigs = useMemo(
    () => slicePage(filteredGroupConfigs, pageGroups, prefs.tablePageSize),
    [filteredGroupConfigs, pageGroups, prefs.tablePageSize],
  );
  const pagedUserConfigs = useMemo(
    () => slicePage(filteredUserConfigs, pageUsers, prefs.tablePageSize),
    [filteredUserConfigs, pageUsers, prefs.tablePageSize],
  );

  const pagedGroupIds = useMemo(
    () => pagedGroupConfigs.map((g) => g.group_id),
    [pagedGroupConfigs],
  );
  const pagedUserIds = useMemo(
    () => pagedUserConfigs.map((u) => u.user_id),
    [pagedUserConfigs],
  );
  const groupPageAllSelected = useMemo(
    () => pagedGroupIds.length > 0 && pagedGroupIds.every((id) => selectedGroupIds.has(id)),
    [pagedGroupIds, selectedGroupIds],
  );
  const userPageAllSelected = useMemo(
    () => pagedUserIds.length > 0 && pagedUserIds.every((id) => selectedUserIds.has(id)),
    [pagedUserIds, selectedUserIds],
  );

  const socialSelectedCount =
    activeSection === "group"
      ? selectedGroupIds.size
      : activeSection === "user"
        ? selectedUserIds.size
        : 0;
  const socialPageAllSelected =
    activeSection === "group"
      ? groupPageAllSelected
      : activeSection === "user"
        ? userPageAllSelected
        : false;

  useEffect(() => {
    const fromHash = sectionFromHash(location.hash);
    if ((fromHash ?? "tables") !== section) {
      setSection(fromHash ?? "tables");
      setSelectedGroupIds(new Set());
      setSelectedUserIds(new Set());
    }
  }, [location.hash]);

  useEffect(() => {
    if (section === "aggregate" && overview && !isMongoOverview(overview)) {
      setSection("tables");
    }
  }, [overview, section]);

  function selectSection(id: DbSectionId) {
    preserveShellMainScroll(() => {
      setSection(id);
      setSelectedGroupIds(new Set());
      setSelectedUserIds(new Set());
      const nextHash = `#${SECTION_META[id].panelId}`;
      if (location.hash !== nextHash) {
        navigate({ pathname: location.pathname, search: location.search, hash: nextHash }, { replace: true });
      }
    });
  }

  function setGroupSelected(id: number, on: boolean) {
    setSelectedGroupIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function setUserSelected(id: number, on: boolean) {
    setSelectedUserIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function toggleSelectAllGroupsOnPage() {
    setSelectedGroupIds((prev) => {
      const next = new Set(prev);
      if (groupPageAllSelected) {
        for (const id of pagedGroupIds) next.delete(id);
      } else {
        for (const id of pagedGroupIds) next.add(id);
      }
      return next;
    });
  }

  function toggleSelectAllUsersOnPage() {
    setSelectedUserIds((prev) => {
      const next = new Set(prev);
      if (userPageAllSelected) {
        for (const id of pagedUserIds) next.delete(id);
      } else {
        for (const id of pagedUserIds) next.add(id);
      }
      return next;
    });
  }

  async function loadAll() {
    setErr("");
    setDbRefreshBusy(true);
    try {
      await Promise.all([overviewQ.refetch(), healthQ.refetch(), tablesQ.refetch()]);
      if (browseTable && activeSection === "tables") await browseQ.refetch();
    } catch (e) {
      setErr(axiosErrorDetail(e));
    } finally {
      setDbRefreshBusy(false);
    }
  }

  async function loadSocialConfigs() {
    setErr("");
    try {
      if (section === "group") await groupQ.refetch();
      if (section === "user") await userQ.refetch();
    } catch (e) {
      setErr(axiosErrorDetail(e));
    }
  }

  async function runAggregate() {
    setAggLoading(true);
    setAggResult("");
    setErr("");
    try {
      const pipeline = JSON.parse(pipelineText) as unknown[];
      const r = await postMongoAggregate({ collection: collection.trim(), pipeline });
      setAggResult(JSON.stringify(r, null, 2));
    } catch (e) {
      setErr(axiosErrorDetail(e));
    } finally {
      setAggLoading(false);
    }
  }

  function onSocialConfigSaved(kind: "group" | "user") {
    setOk(kind === "group" ? "群配置已保存" : "好友配置已保存");
    void loadSocialConfigs();
  }

  function onSocialConfigDeleted(kind: "group" | "user", id: number) {
    setOk(kind === "group" ? `已删除群配置 ${id}` : `已删除好友配置 ${id}`);
    setErr("");
    if (kind === "group") {
      setSelectedGroupIds((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    } else {
      setSelectedUserIds((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
    void loadSocialConfigs();
  }

  function openDeleteConfig(kind: "group" | "user", ids: number[]) {
    const unique = [...new Set(ids)].filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
    if (!unique.length) return;
    setDeleteErr("");
    setDeleteTarget({ kind, ids: unique });
  }

  function closeDeleteConfig() {
    if (deleteBusy) return;
    setDeleteTarget(null);
    setDeleteErr("");
  }

  async function confirmDeleteConfig() {
    if (!deleteTarget) return;
    const { kind, ids } = deleteTarget;
    setDeleteBusy(true);
    setDeleteErr("");
    try {
      if (kind === "group") {
        for (const id of ids) {
          await deleteGroupConfig(id);
        }
        if (groupModalId != null && ids.includes(groupModalId)) setGroupModalId(null);
        setSelectedGroupIds((prev) => {
          const next = new Set(prev);
          for (const id of ids) next.delete(id);
          return next;
        });
        setOk(ids.length === 1 ? `已删除群配置 ${ids[0]}` : `已删除 ${ids.length} 条群配置`);
      } else {
        for (const id of ids) {
          await deleteUserConfig(id);
        }
        setSelectedUserIds((prev) => {
          const next = new Set(prev);
          for (const id of ids) next.delete(id);
          return next;
        });
        setOk(ids.length === 1 ? `已删除好友配置 ${ids[0]}` : `已删除 ${ids.length} 条好友配置`);
      }
      setErr("");
      setDeleteTarget(null);
      void loadSocialConfigs();
    } catch (e) {
      setDeleteErr(axiosErrorDetail(e));
    } finally {
      setDeleteBusy(false);
    }
  }

  function onChromeRefresh() {
    void storageQ.refetch();
    if (activeSection === "backend") {
      void queryClient.invalidateQueries({ queryKey: ["db-backend-config"] });
      void queryClient.invalidateQueries({ queryKey: ["db-migrate-mongo-pg-info"] });
      void overviewQ.refetch();
      void healthQ.refetch();
      return;
    }
    if (activeSection === "group" || activeSection === "user") {
      void loadSocialConfigs();
      return;
    }
    if (activeSection === "lifecycle") {
      void queryClient.invalidateQueries({ queryKey: ["db-lifecycle-catalog"] });
      void queryClient.invalidateQueries({ queryKey: ["db-lifecycle-policies"] });
      return;
    }
    void loadAll();
  }

  const chromeBusy = storageQ.isFetching || (
    activeSection === "backend"
      ? overviewQ.isFetching || healthQ.isFetching
      : activeSection === "group" || activeSection === "user"
        ? socialConfigsBusy
        : activeSection === "lifecycle"
          ? false
        : dbRefreshBusy || overviewQ.isFetching || tablesQ.isFetching || browseBusy);
  const browseableTables = tableMeta.filter((t) => t.browseable);
  const browseColumns = useMemo(
    () => browseSummaryColumns(browseRows?.rows ?? [], browseTable),
    [browseRows, browseTable],
  );
  const listSearch =
    activeSection === "group"
      ? {
          value: groupListQ,
          onChange: (v: string) => {
            setGroupListQ(v);
            setPageGroups(1);
          },
          placeholder: "搜索群号、轮盘、插件…",
          title: "按已加载的群号、轮盘模式和禁用插件筛选",
        }
      : activeSection === "user"
        ? {
            value: userListQ,
            onChange: (v: string) => {
              setUserListQ(v);
              setPageUsers(1);
            },
            placeholder: "搜索 QQ…",
            title: "按已加载的 QQ 号筛选",
          }
        : null;

  const panelTitle =
    activeSection === "backend"
      ? "切库与迁移"
      : activeSection === "tables"
        ? browseTable
          ? `只读浏览 · ${storageTableLabel(browseTable)}`
          : overview?.backend === "postgres"
            ? "表与行数"
            : overview?.backend === "mongodb" ? "集合与文档数" : "表与记录数"
      : activeSection === "aggregate"
        ? "聚合查询"
        : activeSection === "lifecycle"
          ? "保留与清理"
        : activeMeta.label;

  function selectStorageView(next: string) {
    preserveShellMainScroll(() => {
      if (next === "__overview__" || !next) {
        setBrowseTable("");
        setBrowsePage(1);
      } else {
        setBrowseTable(next);
        setBrowsePage(1);
      }
      setBrowseDraft("");
      setBrowseQuery("");
      setBrowseDetail(null);
      setDetailSearch("");
    });
  }

  return (
    <div className="database-page console-hub-page page-viewport">
      {err ? <div className="alert alert--err">{err}</div> : null}
      {ok ? <div className="alert alert--ok">{ok}</div> : null}

      <PageMasthead
        title="数据库"
        responsiveActions
        actions={
          <RefreshIconButton busy={chromeBusy} label="刷新" showLabel onClick={onChromeRefresh} />
        }
      />

      <nav aria-label="数据库分区" className="flex flex-wrap items-start gap-2.5">
        {([
          { title: "存储与查询", ids: ["tables", ...(showAggregate ? ["aggregate" as const] : [])] },
          { title: "配置记录", ids: ["group", "user"] },
          { title: "存储维护", ids: ["lifecycle", "backend"] },
        ] as { title: string; ids: DbSectionId[] }[]).map(({ title, ids }) => (
          <div key={title} role="group" aria-label={title}
            className="seg-tabs--routes flex min-w-0 max-w-full flex-wrap items-center">
            {ids.map((id) => {
              const { label, icon: Icon } = SECTION_META[id];
              return (
                <Button type="button" key={id} variant="ghost" size="sm" aria-pressed={activeSection === id}
                  onClick={() => { if (activeSection !== id) selectSection(id); }}
                  className="min-h-9 gap-1.5 px-2 text-sm font-medium sm:px-3">
                  <Icon size={14} className="hidden shrink-0 sm:block" aria-hidden />
                  {label}
                  {id === "lifecycle" && lifecycleNoticeUnseen ? <NoticeDot title={DATABASE_LIFECYCLE_NOTICE.label} /> : null}
                </Button>
              );
            })}
          </div>
        ))}
      </nav>

      {activeSection === "tables" || listSearch || activeSection === "aggregate" ? (
      <ChromeTools wrapOnNarrow>
        {activeSection === "tables" ? (
          <ChromeField label="视图" icon={Table2} className="shrink-0">
            <Combobox
              value={browseTable || "__overview__"}
              onValueChange={selectStorageView}
              ariaLabel="存储视图"
              placeholder="表总览"
              searchPlaceholder="搜索表名…"
              emptyText="无匹配表"
              searchCount={browseableTables.length}
              searchThreshold={1}
              triggerClassName={cn(CHROME_SELECT_TRIGGER, "max-w-[16rem]")}
              options={[
                {
                  value: "__overview__",
                  label: <ChromeOptionLabel icon={Table2}>表总览</ChromeOptionLabel>,
                  keywords: "表总览 overview",
                },
                ...browseableTables.map((t) => ({
                  value: t.name,
                  label: storageTableLabel(t.name),
                  keywords: `${t.name} ${storageTableLabel(t.name)}`,
                })),
              ]}
            />
          </ChromeField>
        ) : null}

        {activeSection === "tables" ? (
          <SearchInput
            className="min-w-0 flex-1 basis-[11rem]"
            inputClassName={CHROME_SEARCH_INPUT}
            placeholder={browseTable ? "搜索记录内容…" : "搜索表名、集合…"}
            aria-label={browseTable ? "搜索表记录" : "搜索存储对象"}
            value={browseTable ? browseDraft : storageSearch}
            onValueChange={(next) => {
              if (!browseTable) { setStorageSearch(next); return; }
              setBrowseDraft(next);
              if (!next.trim()) {
                setBrowseQuery("");
                setBrowsePage(1);
              }
            }}
          />
        ) : null}

        {listSearch ? (
          <SearchInput
            className="min-w-[8rem] flex-1 basis-[8rem]"
            inputClassName={CHROME_SEARCH_INPUT}
            placeholder={listSearch.placeholder}
            title={listSearch.title}
            aria-label={listSearch.placeholder}
            value={listSearch.value}
            disabled={socialConfigsBusy}
            onValueChange={listSearch.onChange}
          />
        ) : null}

        {activeSection === "group" || activeSection === "user" ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0 gap-1"
                disabled={socialConfigsBusy || deleteBusy}
                aria-label="批量操作"
              >
                {deleteBusy
                  ? "处理中…"
                  : socialSelectedCount ? `已选 ${socialSelectedCount} 条` : "批量操作"}
                <ChevronDown className="size-3.5 opacity-70" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-0 w-max">
              <DropdownMenuItem
                id="social-select-page"
                textValue={socialPageAllSelected ? "取消全选本页" : "全选本页"}
                disabled={
                  activeSection === "group"
                    ? pagedGroupIds.length === 0
                    : pagedUserIds.length === 0
                }
                onSelect={() => {
                  if (activeSection === "group") toggleSelectAllGroupsOnPage();
                  else toggleSelectAllUsersOnPage();
                }}
              >
                {socialPageAllSelected ? "取消全选本页" : "全选本页"}
              </DropdownMenuItem>
              <DropdownMenuItem
                id="social-clear-selection"
                textValue="清除选择"
                disabled={socialSelectedCount === 0}
                onSelect={() => {
                  if (activeSection === "group") setSelectedGroupIds(new Set());
                  else setSelectedUserIds(new Set());
                }}
              >
                清除选择
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                id="social-delete-selected"
                textValue="删除所选配置"
                className="text-destructive focus:text-destructive"
                disabled={socialSelectedCount === 0 || deleteBusy}
                onSelect={() => {
                  if (activeSection === "group") {
                    openDeleteConfig("group", [...selectedGroupIds]);
                  } else {
                    openDeleteConfig("user", [...selectedUserIds]);
                  }
                }}
              >
                删除所选配置
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}

        {activeSection === "aggregate" ? (
          <div className={CHROME_TOOLS_TRAILING}>
            <Button
              type="button"
              size="sm"
              icon={Play}
              disabled={aggLoading || !collection.trim()}
              onClick={() => void runAggregate()}
            >
              {aggLoading ? "执行中…" : "执行"}
            </Button>
          </div>
        ) : null}
      </ChromeTools>
      ) : null}

      <div className="page-viewport__body">
      {activeSection === "tables" || activeSection === "backend" ? <section aria-label="运行中的数据库" className="overflow-hidden rounded-pallas-lg border border-pallas-border bg-card">
        <div className="grid min-w-0 grid-cols-2 gap-x-3 gap-y-3 px-3.5 py-3 sm:px-4 md:grid-cols-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto] xl:items-center">
          <div className="min-w-0 space-y-1">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Database size={14} aria-hidden /> 当前后端
            </p>
            <p className="break-words text-base font-semibold">{backendLabel}</p>
            {backendNote ? <p className="break-words text-xs leading-relaxed text-muted-foreground">{backendNote}</p> : null}
          </div>
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-medium text-muted-foreground">运行健康</p>
            {health && !healthQ.isError ? (
              <>
                {health.status === "healthy" ? (
                  <p className="text-sm font-medium">{healthStatusLabel(health.status)}</p>
                ) : (
                  <Badge variant={healthBadgeVariant(health.status)} size="compact">{healthStatusLabel(health.status)}</Badge>
                )}
                {poolUtil !== "—" ? <p className="text-xs tabular-nums text-muted-foreground">连接池使用率 {poolUtil}</p> : null}
              </>
            ) : (
              <p className={cn("text-sm font-medium", healthQ.isError && "text-muted-foreground")}>
                {healthQ.isError ? "健康状态未更新" : "读取中…"}
              </p>
            )}
          </div>
          {(totalDocuments != null || totalRows != null) ? (
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-medium text-muted-foreground">{totalDocuments != null ? "文档合计" : "行数合计"}</p>
              <p className="break-words text-base font-semibold tabular-nums">{estimatesIncluded || estimatedRows ? "≈" : ""}{nf.format(totalDocuments ?? totalRows ?? 0)}</p>
              <p className="text-xs text-muted-foreground">{totalDocuments != null ? `已统计 ${mongoCollections.length} 个集合${estimatesIncluded ? " · 含估算" : ""}` : `已统计 ${pgTables.length} 张表${estimatedRows ? " · 含估算" : ""}`}</p>
            </div>
          ) : <div className="hidden md:block" />}
          <StorageUsageSummary usage={storage} loading={storageQ.isFetching} error={storageQ.isError} unsupported={storageUnsupported} />
          <Button asChild variant="outline" size="sm" className="col-span-2 justify-self-start md:col-span-4 md:justify-self-end xl:col-span-1">
            <Link to={backupTo} state={backupReturnState}><Archive size={16} aria-hidden /> 备份管理</Link>
          </Button>
        </div>
        {health?.reason && !healthQ.isError ? (
          <p className="border-t border-pallas-border px-3.5 py-2 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere] sm:px-4">{health.reason}</p>
        ) : null}
      </section> : null}

      <Card id={activeMeta.panelId} className={DB_PANEL}>
        <CardHeader className={DB_PANEL_HD}>
          <CardTitle className="panel__title flex min-w-0 flex-wrap items-center gap-1.5 [overflow-wrap:anywhere]">
            <PanelTitleIcon icon={activeSection === "tables" && browseTable ? Table2 : activeMeta.icon} />
            {panelTitle}
            {activeSection === "tables" && !browseTable && storageSearch.trim() ? (
              <span className="text-xs font-normal text-muted-foreground tabular-nums">
                匹配 {nf.format(filteredStorageRows.length)} / {nf.format(storageRows.length)} 项
              </span>
            ) : null}
            {activeSection === "tables" && browseTable && browseRows && browseQuery ? (
              <span className="text-xs font-normal text-muted-foreground tabular-nums">匹配 {nf.format(browseRows.total)} 条</span>
            ) : null}
            {activeSection === "group" && groupQ.data && !groupQ.error && (
              <span className="muted text-xs font-normal tabular-nums">
                {groupListQ.trim() && `匹配 ${nf.format(filteredGroupConfigs.length)} 条 · `}已加载 {nf.format(groupConfigs.length)} 条
              </span>
            )}
            {activeSection === "user" && userQ.data && !userQ.error && (
              <span className="muted text-xs font-normal tabular-nums">
                {userListQ.trim() && `匹配 ${nf.format(filteredUserConfigs.length)} 条 · `}已加载 {nf.format(userConfigs.length)} 条
              </span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className={DB_PANEL_BD}>
          {activeSection === "backend" ? (
            <div className="min-w-0 space-y-4">
              <section aria-labelledby="db-connection-heading" className="space-y-3 rounded-pallas-lg border border-pallas-border p-3.5">
                <header className="space-y-1">
                  <h3 id="db-connection-heading" className="flex items-center gap-2 text-sm font-semibold">
                    <Database size={16} aria-hidden /> 后端连接
                  </h3>
                  <p className="text-xs leading-relaxed text-muted-foreground">保存只修改连接设置，不会复制现有数据；切库前，请先确认目标库已有所需数据</p>
                </header>
                <DatabaseBackendPanel
                  onMessage={(kind, text) => {
                    if (kind === "ok") {
                      setOk(text);
                      setErr("");
                    } else {
                      setErr(text);
                      setOk("");
                    }
                  }}
                />
              </section>
              <details className="group min-w-0 rounded-pallas-lg border border-pallas-border">
                <summary className="flex cursor-pointer list-none items-center gap-2 px-3.5 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                  <ArrowRightLeft size={16} aria-hidden className="shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">MongoDB → PostgreSQL 迁移</span>
                    <span className="block text-xs text-muted-foreground">先备份，再预演；正式迁移会写入目标库</span>
                  </span>
                  <ChevronDown size={16} aria-hidden className="shrink-0 group-open:rotate-180" />
                </summary>
                <div className="space-y-3 border-t border-pallas-border p-3.5">
                  <Button asChild variant="outline" size="sm">
                    <Link to={backupTo} state={backupReturnState}><Archive size={16} aria-hidden /> 前往备份管理</Link>
                  </Button>
                  <DatabaseMigratePanel
                    onMessage={(kind, text) => {
                      if (kind === "ok") {
                        setOk(text);
                        setErr("");
                      } else {
                        setErr(text);
                        setOk("");
                      }
                    }}
                  />
                </div>
              </details>
            </div>
          ) : null}

          {activeSection === "lifecycle" ? <DatabaseLifecyclePanel /> : null}

          {activeSection === "group" ? (
            <>
              <div className="mb-3 flex min-w-0 flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">轮盘、禁用插件及群配置记录</p>
                <Button asChild variant="outline" size="sm"><Link to="/blacklist"><ShieldBan size={16} aria-hidden /> 黑名单管理</Link></Button>
              </div>
              {pluginsQ.error ? (
                <p className="muted" style={{ margin: "0 0 10px" }}>
                  插件列表加载失败，禁用插件列可能显示不全：{axiosErrorDetail(pluginsQ.error)}
                </p>
              ) : null}
              {groupQ.error ? (
                <p className="alert alert--err database-social-config-error" role="alert">
                  群配置加载失败：{axiosErrorDetail(groupQ.error)}
                </p>
              ) : socialConfigsBusy && !groupConfigs.length ? (
                <ConsoleBlockSkeleton lines={5} label="正在加载群配置" />
              ) : !filteredGroupConfigs.length ? (
                <p className="muted">
                  {groupListQ.trim() && groupConfigs.length > 0 ? "没有匹配的群配置" : "暂无群配置"}
                </p>
              ) : (
                <div className="table-wrap">
                  <table className="data console-data-table">
                    <thead>
                      <tr>
                        <th className="database-social-select-col" aria-label="选择">
                          <input
                            type="checkbox"
                            checked={groupPageAllSelected}
                            disabled={deleteBusy || pagedGroupIds.length === 0}
                            aria-label={groupPageAllSelected ? "取消全选本页" : "全选本页"}
                            onChange={() => toggleSelectAllGroupsOnPage()}
                          />
                        </th>
                        <th>群号</th>
                        <th>轮盘</th>
                        <th>禁用插件</th>
                        <th style={{ minWidth: 112, width: "1%" }}>操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedGroupConfigs.map((g: GroupConfigPublic) => (
                        <tr key={g.group_id}>
                          <td className="database-social-select-col">
                            <input
                              type="checkbox"
                              checked={selectedGroupIds.has(g.group_id)}
                              disabled={deleteBusy}
                              aria-label={`选择群 ${g.group_id}`}
                              onChange={(e) => setGroupSelected(g.group_id, e.target.checked)}
                            />
                          </td>
                          <td>{g.group_id}</td>
                          <td>{rouletteModeLabel(g.roulette_mode)}</td>
                          <td className="muted">{formatDisabledPluginIds(g.disabled_plugins, plugins) || "—"}</td>
                          <td>
                            <div className="console-table-actions">
                              <ConsoleTableEdit onClick={() => setGroupModalId(g.group_id)} />
                              <ConsoleTableEdit
                                label="删除"
                                variant="danger"
                                disabled={deleteBusy}
                                onClick={() => openDeleteConfig("group", [g.group_id])}
                              />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {!socialConfigsBusy && filteredGroupConfigs.length > 0 ? (
                <ConsolePagerBar
                  page={pageGroups}
                  pageSize={prefs.tablePageSize}
                  total={filteredGroupConfigs.length}
                  onPageChange={setPageGroups}
                  onPageSizeChange={prefs.setTablePageSize}
                />
              ) : null}
            </>
          ) : null}

          {activeSection === "user" ? (
            <>
              <div className="mb-3 flex min-w-0 flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">已持久化的好友配置记录；封禁、解禁与操作历史已移至黑名单</p>
                <Button asChild variant="outline" size="sm"><Link to="/blacklist"><ShieldBan size={16} aria-hidden /> 黑名单管理</Link></Button>
              </div>
              {userQ.error ? (
                <p className="alert alert--err database-user-config-error" role="alert">
                  好友配置加载失败：{axiosErrorDetail(userQ.error)}
                </p>
              ) : socialConfigsBusy && !userConfigs.length ? (
                <ConsoleBlockSkeleton lines={4} label="正在加载好友配置" />
              ) : !filteredUserConfigs.length ? (
                <p className="muted">
                  {userListQ.trim() && userConfigs.length > 0
                    ? "没有匹配的好友配置"
                    : "暂无好友配置"}
                </p>
              ) : (
                <div className="table-wrap">
                  <table className="data console-data-table">
                    <thead>
                      <tr>
                        <th className="database-social-select-col" aria-label="选择">
                          <input
                            type="checkbox"
                            checked={userPageAllSelected}
                            disabled={deleteBusy || pagedUserIds.length === 0}
                            aria-label={userPageAllSelected ? "取消全选本页" : "全选本页"}
                            onChange={() => toggleSelectAllUsersOnPage()}
                          />
                        </th>
                        <th>QQ</th>
                        <th style={{ minWidth: 112, width: "1%" }}>操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedUserConfigs.map((u: UserConfigPublic) => (
                        <tr key={u.user_id}>
                          <td className="database-social-select-col">
                            <input
                              type="checkbox"
                              checked={selectedUserIds.has(u.user_id)}
                              disabled={deleteBusy}
                              aria-label={`选择 QQ ${u.user_id}`}
                              onChange={(e) => setUserSelected(u.user_id, e.target.checked)}
                            />
                          </td>
                          <td>{u.user_id}</td>
                          <td>
                            <div className="console-table-actions">
                              <ConsoleTableEdit
                                label="删除"
                                variant="danger"
                                disabled={deleteBusy}
                                onClick={() => openDeleteConfig("user", [u.user_id])}
                              />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {!socialConfigsBusy && filteredUserConfigs.length > 0 ? (
                <ConsolePagerBar
                  page={pageUsers}
                  pageSize={prefs.tablePageSize}
                  total={filteredUserConfigs.length}
                  onPageChange={setPageUsers}
                  onPageSizeChange={prefs.setTablePageSize}
                />
              ) : null}
            </>
          ) : null}

          {activeSection === "tables" ? (
            browseTable ? (
              browseUnsupported && !browsePending ? (
                <p role="status" className="text-sm text-muted-foreground">当前 Bot 不支持跨页搜索，请更新 Bot，或清空搜索查看记录</p>
              ) : browseQ.isError && !browseRows && !browsePending ? (
                <p role="alert" className="text-sm text-destructive">记录读取失败：{axiosErrorDetail(browseQ.error)}</p>
              ) : browseBusy && !browseRows ? (
                <ConsoleBlockSkeleton lines={4} label="正在加载行" />
              ) : browseRows ? (
                <>
                  <p className="muted" style={{ margin: "0 0 8px", fontSize: 12 }}>
                    {browseQuery ? "按记录内容跨页搜索；" : ""}列表仅显示短字段；完整内容请点「查看」
                    {browseQuery && ["group_config", "user_config"].includes(browseTable) ? "；配置记录最多检索 10,000 条" : ""}
                    {browseBusy ? " 刷新中…" : ""}
                  </p>
                  {browseQ.isError ? <p role="alert" className="mb-2 text-sm text-destructive">刷新失败，显示上次读取的记录</p> : null}
                  {browseTable === "blacklist_audit" ? <Button asChild variant="outline" size="sm" className="mb-3"><Link to="/blacklist"><ShieldBan size={16} aria-hidden /> 黑名单管理</Link></Button> : null}
                  <div className="hidden md:block table-wrap">
                    <table className="data console-data-table">
                      <thead>
                        <tr>
                          {browseColumns.map((col) => (
                            <th key={col}>{browseColumnLabel(browseTable, col)}</th>
                          ))}
                          <th style={{ minWidth: 72, width: "1%" }}>操作</th>
                        </tr>
                      </thead>
                      <tbody>
                        {browseRows.rows.length ? (
                          browseRows.rows.map((r, idx) => (
                            <tr key={`${browseTable}-${idx}`}>
                              {browseColumns.map((col) => (
                                <td
                                  key={col}
                                  className="muted"
                                  style={{
                                    maxWidth: 140,
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                  }}
                                  title={formatBrowseCell(r[col], browseTable, col)}
                                >
                                  {formatBrowseCell(r[col], browseTable, col)}
                                </td>
                              ))}
                              <td>
                                <ConsoleTableEdit label="查看" onClick={() => { setDetailSearch(""); setBrowseDetail(r); }} />
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td
                              className="muted"
                              colSpan={Math.max(1, browseColumns.length) + 1}
                            >
                              {browseQuery ? "没有匹配的记录" : "暂无数据"}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <ul className="md:hidden divide-y divide-[var(--surface-divider)]" aria-label="表记录">
                    {browseRows.rows.map((row, idx) => (
                      <li key={`${browseTable}-${idx}`} className="min-w-0 space-y-2 py-3 first:pt-0">
                        <dl className="grid min-w-0 grid-cols-2 gap-x-3 gap-y-2">
                          {browseColumns.map((col) => <div key={col} className="min-w-0">
                            <dt className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{browseColumnLabel(browseTable, col)}</dt>
                            <dd className="text-sm [overflow-wrap:anywhere]">{formatBrowseCell(row[col], browseTable, col)}</dd>
                          </div>)}
                        </dl>
                        <Button size="sm" variant="outline" icon={Eye}
                          onClick={() => { setDetailSearch(""); setBrowseDetail(row); }}>查看记录</Button>
                      </li>
                    ))}
                  </ul>
                  {!browseRows.rows.length && <p className="md:hidden text-sm text-muted-foreground">{browseQuery ? "没有匹配的记录" : "暂无数据"}</p>}
                  <ConsolePagerBar
                    page={browsePage}
                    pageSize={prefs.tablePageSize}
                    total={browseRows.total}
                    shownCount={browseRows.rows.length}
                    busy={browseBusy}
                    onPageChange={setBrowsePage}
                    onPageSizeChange={(size) => {
                      prefs.setTablePageSize(size);
                      setBrowsePage(1);
                    }}
                  />
                </>
              ) : (
                <p className="muted" style={{ margin: 0 }}>
                  暂无数据
                </p>
              )
            ) : !overview && !tableMeta.length && !storageRows.length && (overviewQ.isFetching || tablesQ.isFetching || storageQ.isFetching) ? (
              <ConsoleBlockSkeleton lines={4} label="正在加载存储明细" />
            ) : filteredStorageRows.length === 0 ? (
              <p className="text-sm text-muted-foreground">{overviewQ.isError || tablesQ.isError ? "存储明细暂不可用" : storageSearch.trim() && storageRows.length > 0 ? "没有匹配的存储对象" : "暂无存储对象"}</p>
            ) : (
              <>
                {storage ? (
                  <p className="mb-3 text-xs text-muted-foreground">
                    占用含索引、按已测对象合计计算占比{storage.tables_complete ? "" : " · 部分统计"}
                    {storage.backend === "sqlite" ? " · 表占比不含 WAL、SHM 及空闲页" : ""}
                  </p>
                ) : null}
                <div className="hidden md:block table-wrap">
                  <table className="data console-data-table database-page__storage-table">
                    <thead>
                      <tr>
                        <th>{overview?.backend === "mongodb" ? "集合" : "表名"}</th>
                        {overview?.backend === "mongodb" ? <th>文档字段</th> : null}
                        <th>数量</th>
                        <th>占用 / 占比</th>
                        <th>浏览</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStorageRows.map((row) => (
                        <tr key={row.name}>
                          <td className="[overflow-wrap:anywhere] font-semibold">
                            {storageTableLabel(row.name)}
                            {storageTableLabel(row.name) !== row.name ? <small className="block text-xs font-normal text-muted-foreground">{row.name}</small> : null}
                          </td>
                          {overview?.backend === "mongodb" ? <td className="muted [overflow-wrap:anywhere]">{row.document ?? "—"}</td> : null}
                          <td className="tabular-nums" title={row.countEstimated ? "估算值" : undefined}>
                            {row.count == null ? "—" : `${row.countEstimated ? "≈" : ""}${nf.format(row.count)}`}
                          </td>
                          <td className="min-w-[7rem]"><StorageSize bytes={row.sizeBytes} total={storage?.known_table_bytes} /></td>
                          <td>
                            {row.browseable ? (
                              <Button type="button" size="sm" variant="outline" icon={Eye} onClick={() => selectStorageView(row.name)}>只读</Button>
                            ) : <span className="muted">概览</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul className="md:hidden divide-y divide-[var(--surface-divider)]" aria-label="存储占用明细">
                  {filteredStorageRows.map(row => (
                    <li key={row.name} className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(5rem,0.72fr)] items-start gap-x-3 gap-y-1.5 py-3 first:pt-0">
                      <div className="min-w-0">
                        <p className="font-semibold [overflow-wrap:anywhere]">{storageTableLabel(row.name)}</p>
                        {storageTableLabel(row.name) !== row.name ? <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{row.name}</p> : null}
                        {row.document ? <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{row.document}</p> : null}
                        <p className="text-xs tabular-nums text-muted-foreground">{row.count == null ? "数量 —" : `${row.countEstimated ? "≈" : ""}${nf.format(row.count)} 条`}</p>
                      </div>
                      <StorageSize bytes={row.sizeBytes} total={storage?.known_table_bytes} />
                      {row.browseable ? <Button type="button" size="sm" variant="outline" icon={Eye} className="justify-self-start col-span-2" onClick={() => selectStorageView(row.name)}>只读</Button> : null}
                    </li>
                  ))}
                </ul>
              </>
            )
          ) : null}

          {activeSection === "aggregate" && showAggregate ? (
            <>
              <div style={{ marginBottom: 12 }}>
                <label className="muted" style={{ display: "block", marginBottom: 6 }}>
                  集合
                </label>
                {mongoCollections.length ? (
                  <Combobox
                    value={collection || "__none__"}
                    onValueChange={(v) => setCollection(v === "__none__" ? "" : v)}
                    ariaLabel="集合"
                    placeholder="选择集合"
                    searchPlaceholder="搜索集合…"
                    emptyText="无匹配集合"
                    searchCount={mongoCollections.length}
                    triggerClassName="h-9 w-full max-w-[26.25rem]"
                    options={[
                      { value: "__none__", label: "选择集合", keywords: "选择集合" },
                      ...mongoCollections.map((c) => ({
                        value: c.name,
                        label: `${c.name}（${nf.format(c.count)}）`,
                        keywords: c.name,
                      })),
                    ]}
                  />
                ) : (
                  <div style={{ maxWidth: 360, width: "100%" }}>
                    <Input placeholder="集合名" value={collection} onChange={(e) => setCollection(e.target.value)} />
                  </div>
                )}
              </div>
              <label className="muted" style={{ display: "block", marginBottom: 6 }}>
                聚合管道（JSON 数组）
              </label>
              <NativeTextarea
                autoComplete="off"
                className="inp"
                rows={8}
                value={pipelineText}
                spellCheck={false}
                placeholder='例如 [{"$limit":20}]'
                onChange={(e) => setPipelineText(e.target.value)}
              />
              {aggResult ? (
                <div style={{ marginTop: 16 }}>
                  <div className="muted" style={{ marginBottom: 8 }}>
                    查询结果
                  </div>
                  <pre className="pre-block">{aggResult}</pre>
                </div>
              ) : null}
            </>
          ) : null}
        </CardContent>
      </Card>

      </div>
      <GroupSocialConfigModal
        open={groupModalId != null}
        groupId={groupModalId}
        onOpenChange={(o) => {
          if (!o) setGroupModalId(null);
        }}
        onSaved={() => onSocialConfigSaved("group")}
        onDeleted={() => {
          if (groupModalId != null) onSocialConfigDeleted("group", groupModalId);
        }}
      />
      <ConsoleDeleteConfirmModal
        open={deleteTarget != null}
        title={deleteTarget?.kind === "user" ? "删除好友配置" : "删除群配置"}
        subtitle={
          deleteTarget?.kind === "user"
            ? `将删除以下好友的配置（共 ${deleteTarget.ids.length} 条），包括全局封禁设置，无法撤销`
            : deleteTarget
              ? `将删除以下群的配置（共 ${deleteTarget.ids.length} 条），包括封禁、轮盘、禁用插件和拉黑设置，无法撤销`
              : ""
        }
        items={
          deleteTarget
            ? deleteTarget.ids.map((id) => ({
                key: String(id),
                label: deleteTarget.kind === "user" ? `QQ ${id}` : `群 ${id}`,
              }))
            : []
        }
        listLabel={deleteTarget?.kind === "user" ? "好友" : "群"}
        busy={deleteBusy}
        error={deleteErr}
        titleId="db-social-config-delete-title"
        onClose={closeDeleteConfig}
        onConfirm={() => void confirmDeleteConfig()}
      />

      <Dialog
        open={browseDetail != null}
        onOpenChange={(open) => {
          if (!open) setBrowseDetail(null);
        }}
      >
        <DialogContent className="max-w-[min(42rem,calc(100vw-24px))] gap-0 overflow-hidden p-0">
          <DialogHeader className="border-b border-b-[var(--surface-divider)] px-4 py-3 text-left">
            <DialogTitle className="break-words text-left">
              {browseTable ? `${storageTableLabel(browseTable)} · ` : ""}
              {browseDetail ? browseRowIdLabel(browseDetail) : "行详情"}
            </DialogTitle>
          </DialogHeader>
          <div className="px-4 pt-3">
            <SearchInput aria-label="搜索记录字段" placeholder="搜索字段名、值…" value={detailSearch} onValueChange={setDetailSearch} />
          </div>
          <div className="max-h-[min(65vh,34rem)] overflow-auto px-4 py-3">
            <pre className="pre-block" style={{ margin: 0, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
              {browseDetail ? formatBrowseRowJson(detailSearch.trim() ? Object.fromEntries(
                Object.entries(browseDetail).filter(([key, value]) => rowMatchesNeedle(listNeedle(detailSearch), [
                  key, browseColumnLabel(browseTable, key), typeof value === "string" ? value : JSON.stringify(value),
                ])),
              ) : browseDetail) : ""}
            </pre>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
