import { queryKeys } from "@/api/queryKeys";
import { Fragment, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Brain, ChevronDown, ChevronRight, LayoutGrid, LogOut, PanelLeftClose, PanelLeftOpen, RotateCcw, RotateCw, Search, Settings2, X } from "lucide-react";
import brandMarkAsset from "@/assets/brand-avatar.png?url";
import { fetchHealth } from "@/api/health";
import {
  fetchCommunityPluginStore,
  fetchOfficialExtensions,
  fetchUpdateCheckAll,
  fetchWebuiAutoUpdateStatus,
} from "@/api/fullConsole";
import { fetchAiInstallStatus, fetchPlugins } from "@/api/console";
import { pendingAutoUpdateLabel } from "@/utils/autoUpdateNotice";
import { MAIN_NAV_ITEMS, buildNavEntries, isLogErrorsPath, isNavActive, mainNavItemForPath, sectionIcon } from "@/config/mainNav";
import type { MainNavItem } from "@/config/mainNav";
import {
  activeAiWorkspaceItem, aiRouteUsesSharedGroup, aiScopeSearch, aiWorkspaceLink, AI_WORKSPACE_ITEMS, canonicalAiHref, isAiWorkspace,
} from "@/config/aiWorkspaceNav";
import { AiRememberedScope, useAiWorkspaceLink } from "@/components/ai/AiWorkspaceNavigation";
import { PLUGIN_STORE_SEEN_EVENT, summarizePluginStoreNotice, countAvailablePluginUpdates } from "@/utils/pluginStoreNotice";
import {
  isNavigationNoticeUnseen,
  markNavigationNoticeSeen,
  NAVIGATION_NOTICE_SEEN_EVENT,
} from "@/utils/navigationNotice";
import BotRestartProgressDialog from "@/components/BotRestartProgressDialog";
import { DraftProtectionProvider, useHasDirtyDraft } from "@/components/DraftProtection";
import ConsolePageSkeleton from "@/components/ConsolePageSkeleton";
import PageRouteErrorBoundary from "@/components/PageRouteErrorBoundary";
import ConsoleToastHost from "@/components/ConsoleToastHost";
import StatusTone from "@/components/StatusTone";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import MobileTabBar from "@/layout/MobileTabBar";
import ConsoleWallpaper from "@/layout/ConsoleWallpaper";
import { useBotSystemRestart } from "@/hooks/useBotSystemRestart";
import { cn } from "@/lib/utils";
import {
  botRestartInProgress,
  getBotRestartSession,
  subscribeBotRestartSession,
} from "@/state/botRestartSession";
import { startUiPreferencesSync, stopUiPreferencesSync } from "@/theme/uiPreferencesSync";
import { readPrefs, writePrefs, subscribeSidebarCollapsed, writeSidebarCollapsed, type WorkspaceSwitchMode } from "@/theme/applyShellTheme";
import { PALLAS_SHELL_EXTERNAL_LINKS } from "@/utils/pallasExternalLinks";
import { prefetchConsoleShell } from "@/utils/prefetchConsoleShell";
import { prefetchRouteChunk } from "@/utils/prefetchRoute";
import { querySettled } from "@/utils/querySettled";
import { botStartupVersion, compactShellVersion, consoleResourceVersionLabel } from "@/utils/versionDisplay";
import { CONFIG_RESULT_LIMIT, searchPages, searchConfigFields, searchInstalledPlugins, searchQuickActions } from "@/config/globalSearch";
import { useConfigSearchIndex } from "@/hooks/useConfigSearchIndex";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandGroup,
  CommandItem,
  CommandList,
} from "@/components/ui/command";

const brandMarkUrl = String(brandMarkAsset);
const SIDEBAR_GROUPS_KEY = "pallas.react.sidebar.groups.collapsed";
const SHELL_NOTICE_DEFER_MS = 1200;
const SHELL_MAIN_NAV = MAIN_NAV_ITEMS.filter((item) => !isAiWorkspace(item.to));
const PLUGINS_NAV_ITEM = SHELL_MAIN_NAV.find((item) => item.to === "/plugins");
const LOGS_NAV_ITEM = SHELL_MAIN_NAV.find((item) => item.to === "/logs");
const AI_WORKSPACE_ENTRY = "/ai/config/provider";

function preventCurrentWorkspaceNavigation(event: MouseEvent<HTMLAnchorElement>, current: boolean) {
  if (current && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
  }
}

function MobileVersionBadge({ webui, bot, webuiCommit, botCommit }: {
  webui: string; bot?: string; webuiCommit?: string; botCommit?: string;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="shell__brand-versions shell__brand-versions--topbar"
          aria-label="查看版本信息" title={`WebUI ${webui}\nBot ${bot ?? "未确认"}`}>
          <span className="badge badge--version badge--compact shell__brand-version-label">
            {compactShellVersion(webui)}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="max-w-[calc(100vw-32px)] space-y-3 p-3" aria-label="版本信息">
        {[{ label: "WebUI", value: webui, commit: webuiCommit }, { label: "Bot 启动版本", value: bot, commit: botCommit }].map(row => (
          <div key={row.label} className="min-w-0">
            <div className="text-xs text-muted-foreground">{row.label}</div>
            <div className="break-all text-sm font-medium">{row.value || "未确认"}</div>
            {row.commit && <div className="break-all font-mono text-xs text-muted-foreground">{row.commit}</div>}
          </div>
        ))}
      </PopoverContent>
    </Popover>
  );
}

function WorkspaceSwitch({
  aiActive,
  regularHref,
  aiHref,
  mode = "tabs",
}: {
  aiActive: boolean;
  regularHref: string;
  aiHref: string;
  mode?: WorkspaceSwitchMode;
}) {
  const target = aiActive ? regularHref : aiHref;
  const CurrentIcon = aiActive ? Brain : LayoutGrid;
  const TargetIcon = aiActive ? LayoutGrid : Brain;
  if (mode === "bottom") return (
    <Link className="shell__workspace-action shell__workspace-action--bottom" to={target}
      title={aiActive ? "返回常规" : "进入 AI 工作区"} aria-label={aiActive ? "返回常规" : "进入 AI 工作区"}
      onFocus={() => prefetchRouteChunk(target)} onMouseEnter={() => prefetchRouteChunk(target)}>
      <TargetIcon size={16} aria-hidden /> <span>{aiActive ? "返回常规" : "进入 AI 工作区"}</span>
    </Link>
  );
  if (mode === "dropdown") return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" size="sm" variant="outline" className="shell__workspace-action" aria-label={`切换工作区：${aiActive ? "AI 工作区" : "常规"}`}>
          <CurrentIcon size={16} aria-hidden /> <span>{aiActive ? "AI 工作区" : "常规"}</span><ChevronDown className="shell__workspace-chevron" size={14} aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem asChild className="gap-[8px]"><Link to={regularHref} aria-current={!aiActive ? "location" : undefined}
          onClick={(event) => preventCurrentWorkspaceNavigation(event, !aiActive)}><LayoutGrid size={16} aria-hidden /> <span>常规</span></Link></DropdownMenuItem>
        <DropdownMenuItem asChild className="gap-[8px]"><Link to={aiHref} aria-current={aiActive ? "location" : undefined}
          onClick={(event) => preventCurrentWorkspaceNavigation(event, aiActive)}><Brain size={16} aria-hidden /> <span>AI 工作区</span></Link></DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  return (
    <div className="shell__workspace-switch seg-tabs--routes" role="group" aria-label="切换工作区">
      <Link
        to={regularHref}
        aria-current={!aiActive ? "location" : undefined}
        onClick={(event) => {
          if (aiActive) prefetchRouteChunk(regularHref);
          preventCurrentWorkspaceNavigation(event, !aiActive);
        }}
        onMouseEnter={() => { if (aiActive) prefetchRouteChunk(regularHref); }}
        onFocus={() => { if (aiActive) prefetchRouteChunk(regularHref); }}
        onTouchStart={() => { if (aiActive) prefetchRouteChunk(regularHref); }}
        title="常规"
      >
        <LayoutGrid size={16} aria-hidden />
        <span>常规</span>
      </Link>
      <Link
        to={aiHref}
        aria-current={aiActive ? "location" : undefined}
        onClick={(event) => {
          if (!aiActive) prefetchRouteChunk(aiHref);
          preventCurrentWorkspaceNavigation(event, aiActive);
        }}
        onMouseEnter={() => { if (!aiActive) prefetchRouteChunk(aiHref); }}
        onFocus={() => { if (!aiActive) prefetchRouteChunk(aiHref); }}
        onTouchStart={() => { if (!aiActive) prefetchRouteChunk(aiHref); }}
        title="AI 工作区"
      >
        <Brain size={16} aria-hidden />
        <span>AI 工作区</span>
      </Link>
    </div>
  );
}


function logout() {
  stopUiPreferencesSync();
  const root = ((import.meta.env.BASE_URL as string) || "/pallas/").replace(/\/$/, "");
  const form = document.createElement("form");
  form.method = "POST";
  form.action = `${root}/logout`;
  form.style.display = "none";
  document.body.appendChild(form);
  form.submit();
}

// 与 app.css 的 lg 一致：小于 1024px 走顶栏 + 抽屉。
const SHELL_NARROW_QUERY = "(width < 64rem)";
// Keep in sync with the dock's media query in app.css and liquid-surface.css.
const SHELL_DOCK_QUERY = "(width < 48rem) and (min-height: 540px)";

function useShellMediaQuery(query: string) {
  const [matches, setMatches] = useState(
    () => typeof window !== "undefined" && window.matchMedia(query).matches,
  );
  useEffect(() => {
    const mq = window.matchMedia(query);
    const fn = () => setMatches(mq.matches);
    fn();
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, [query]);
  return matches;
}

function readCollapsedGroups(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(SIDEBAR_GROUPS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function navExact(pathname: string, to: string): boolean {
  if (to === "/") return pathname === "/";
  if (to.startsWith("/ai/config")) return pathname.startsWith("/ai/config");
  return pathname === to;
}

function NavItemLink({
  item,
  linkClass,
  child,
  onNavigate,
  notices,
  workspace = false,
  railCollapsed = false,
}: {
  item: MainNavItem;
  linkClass: string;
  child?: boolean;
  onNavigate?: (to: string) => boolean;
  notices?: Partial<Record<string, string | null | undefined>>;
  workspace?: boolean;
  railCollapsed?: boolean;
}) {
  const location = useLocation();
  const Icon = item.icon;
  const active = workspace
    ? activeAiWorkspaceItem(location.pathname, location.search)?.to === item.to
    : isNavActive(location.pathname, item.to);
  const exact = workspace ? active : navExact(location.pathname, item.to);
  const workspaceLink = useAiWorkspaceLink();
  const to = workspace ? workspaceLink(item.to) : item.to;
  const notice = notices?.[item.to] || null;
  const showNotice = Boolean(notice);
  const linkRef = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (active || exact) {
      linkRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [active, exact, location.pathname]);
  return (
    <div className={cn("shell__nav-item", child && "shell__nav-item--child")}>
      <Tooltip>
      <TooltipTrigger asChild>
      <Link
        ref={linkRef}
        to={to}
        onClick={(event) => {
          if (!exact) prefetchRouteChunk(to);
          // Release the drawer's modal layer before routing can open a draft confirmation.
          if (onNavigate && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
            if (onNavigate(to)) event.preventDefault();
          }
        }}
        onMouseEnter={() => { if (!exact) prefetchRouteChunk(to); }}
        onFocus={() => { if (!exact) prefetchRouteChunk(to); }}
        onTouchStart={() => { if (!exact) prefetchRouteChunk(to); }}
        title={railCollapsed ? undefined : notice ? `${item.label} · ${notice}` : item.label}
        className={cn(
          linkClass,
          child && "shell__nav-link--child",
          !workspace && item.to === "/" && "shell__nav-link--root",
          active && "is-router-active",
          exact && "is-router-exact",
        )}
        aria-current={exact ? "page" : active && item.to === "/logs" ? "location" : undefined}
        aria-label={showNotice ? `${item.label}（${notice}）` : item.label}
      >
        <Icon className="shell__nav-ico" width={18} height={18} aria-hidden />
        <span className="shell__nav-text">
          <span className="shell__nav-label">
            <span className="shell__nav-label-text">{item.label}</span>
            {showNotice ? <span className="shell__nav-notice-dot" aria-hidden /> : null}
          </span>
        </span>
      </Link>
      </TooltipTrigger>
      {railCollapsed ? <TooltipContent side="right">{notice ? `${item.label} · ${notice}` : item.label}</TooltipContent> : null}
      </Tooltip>
    </div>
  );
}

function NavTree({
  onNavigate,
  mobile,
  railCollapsed,
  navNotices,
  hidePinnedPlugins = false,
}: {
  onNavigate?: (to: string) => boolean;
  mobile?: boolean;
  /** 桌面侧栏收起：扁平图标轨，隐藏分组折叠头 */
  railCollapsed?: boolean;
  navNotices?: Partial<Record<string, string | null | undefined>>;
  hidePinnedPlugins?: boolean;
}) {
  const location = useLocation();
  const entries = useMemo(
    () => buildNavEntries(hidePinnedPlugins ? SHELL_MAIN_NAV.filter((item) => item.to !== "/plugins") : SHELL_MAIN_NAV),
    [hidePinnedPlugins],
  );
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>(() => readCollapsedGroups());
  const linkClass = mobile ? "shell-mobile-nav__link" : "shell__nav-link";

  if (isAiWorkspace(location.pathname)) {
    return (
      <div className="shell__ai-nav">
        {buildNavEntries(AI_WORKSPACE_ITEMS).map((entry) => entry.kind === "group" ? (
          <div key={entry.section} className="shell__ai-nav-group" role="group" aria-label={entry.section}>
            {!railCollapsed ? <div className="shell__ai-nav-label" aria-hidden>{entry.section}</div> : null}
            {entry.items.map((item) => <NavItemLink key={item.to} item={item} workspace linkClass={linkClass} railCollapsed={railCollapsed} onNavigate={onNavigate} />)}
          </div>
        ) : null)}
      </div>
    );
  }

  function groupContainsActive(items: MainNavItem[]): boolean {
    return items.some((item) => isNavActive(location.pathname, item.to));
  }

  function isGroupOpen(section: string, items: MainNavItem[]): boolean {
    if (railCollapsed) return true;
    if (groupContainsActive(items)) return true;
    return !collapsedMap[section];
  }

  function toggleGroup(section: string, items: MainNavItem[]) {
    if (railCollapsed) return;
    if (groupContainsActive(items)) return;
    setCollapsedMap((prev) => {
      const next = { ...prev, [section]: !prev[section] };
      try {
        localStorage.setItem(SIDEBAR_GROUPS_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  return (
    <>
      {entries.map((entry) => {
        if (entry.kind === "item") {
          return (
            <NavItemLink
              key={entry.item.to}
              item={entry.item}
              linkClass={linkClass}
              railCollapsed={railCollapsed}
              onNavigate={onNavigate}
              notices={navNotices}
            />
          );
        }

        const open = isGroupOpen(entry.section, entry.items);
        const SectionIcon = sectionIcon(entry.section);
        const groupHasNotice = entry.items.some((item) => Boolean(navNotices?.[item.to]));
        return (
          <div key={entry.section} className={cn("shell__nav-group", open && "shell__nav-group--open")}>
            {railCollapsed ? null : (
              <button
                type="button"
                className={cn(mobile ? "shell-mobile-nav__link shell__nav-group-toggle" : "shell__nav-group-toggle")}
                aria-expanded={open}
                aria-label={`${entry.section}菜单`}
                onClick={() => toggleGroup(entry.section, entry.items)}
              >
                <SectionIcon className="shell__nav-ico" width={18} height={18} aria-hidden />
                <span className="shell__nav-text">
                  <span className="shell__nav-label">
                    <span className="shell__nav-label-text">{entry.section}</span>
                    {groupHasNotice ? <span className="shell__nav-notice-dot" aria-hidden /> : null}
                  </span>
                </span>
                <span className="shell__nav-group-chevron" aria-hidden="true">
                  <ChevronRight className="size-4" aria-hidden />
                </span>
              </button>
            )}
            {open ? (
              <div className="shell__nav-group-children">
                {entry.items.map((item) => (
                  <NavItemLink
                    key={item.to}
                    item={item}
                    linkClass={linkClass}
                    child={!mobile}
                    railCollapsed={railCollapsed}
                    onNavigate={onNavigate}
                    notices={navNotices}
                  />
                ))}
              </div>
            ) : null}
          </div>
        );
      })}
    </>
  );
}

export default function AppShell() {
  return <DraftProtectionProvider><AppShellContent /></DraftProtectionProvider>;
}

function AppShellContent() {
  const hasDirtyDraft = useHasDirtyDraft();
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const isNarrow = useShellMediaQuery(SHELL_NARROW_QUERY);
  const showDock = useShellMediaQuery(SHELL_DOCK_QUERY) && isNarrow;
  const [sidebarPrefs, setSidebarPrefs] = useState(readPrefs);
  const collapsed = sidebarPrefs.sidebarCollapsed;
  useEffect(() => subscribeSidebarCollapsed(() => setSidebarPrefs(readPrefs())), []);
  useEffect(() => startUiPreferencesSync(), []);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileMenuFromMore, setMobileMenuFromMore] = useState(false);
  const [quickNavOpen, setQuickNavOpen] = useState(false);
  const [quickNavQuery, setQuickNavQuery] = useState("");
  const quickNavIndex = useConfigSearchIndex(quickNavOpen && !!quickNavQuery.trim());
  const pluginCatalog = useQuery({
    queryKey: queryKeys.plugins,
    queryFn: () => fetchPlugins(),
    enabled: quickNavOpen && !!quickNavQuery.trim(),
    staleTime: 60_000,
    retry: false,
  });
  const quickPlugins = useMemo(() => searchInstalledPlugins(pluginCatalog.data, quickNavQuery), [pluginCatalog.data, quickNavQuery]);
  const quickActions = searchQuickActions(quickNavQuery, document.documentElement.dataset.theme === "dark");
  const quickPages = useMemo(() => searchPages(quickNavQuery), [quickNavQuery]);
  const quickConfigs = useMemo(() => searchConfigFields(quickNavIndex.data ?? undefined, quickNavQuery), [quickNavIndex.data, quickNavQuery]);
  const quickNavCloseRef = useRef<HTMLButtonElement>(null);
  const quickNavSearchRef = useRef<HTMLInputElement>(null);
  const quickNavKeyboard = useRef(false);
  const mobileRestartPending = useRef<boolean | null>(null);
  const mobileRoutePending = useRef<string | null>(null);
  useEffect(() => {
    if (!quickNavOpen) setQuickNavQuery("");
  }, [quickNavOpen]);
  const mobileMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileMenuReturnFocusRef = useRef<HTMLButtonElement | null>(null);
  const desktopQuickNavTriggerRef = useRef<HTMLButtonElement>(null);
  const quickNavReturnFocusRef = useRef<HTMLElement | null>(null);
  const mobileMenuPath = useRef(location.pathname);
  const currentPath = useRef(location.pathname);
  const aiActive = isAiWorkspace(location.pathname);
  const currentHref = location.pathname + location.search + location.hash;
  const lastRegularHref = useRef("/");
  const lastAiHref = useRef(AI_WORKSPACE_ENTRY);
  const lastAiScope = useRef("");
  const canonicalHref = canonicalAiHref(currentHref);
  const scopedHere = aiRouteUsesSharedGroup(location.pathname, location.search);
  const rememberedAiScope = scopedHere ? aiScopeSearch(location.search) : lastAiScope.current;
  useEffect(() => {
    if (aiActive) lastAiHref.current = canonicalHref;
    else lastRegularHref.current = currentHref;
    if (scopedHere) lastAiScope.current = aiScopeSearch(location.search);
  }, [aiActive, canonicalHref, currentHref, scopedHere, location.search]);
  const workspaceSwitch = (
    <WorkspaceSwitch
      aiActive={aiActive}
      regularHref={aiActive ? lastRegularHref.current : currentHref}
      aiHref={aiActive ? canonicalHref : lastAiHref.current}
      mode={isNarrow ? "tabs" : sidebarPrefs.workspaceSwitchMode}
    />
  );
  const [pluginStoreSeenRev, setPluginStoreSeenRev] = useState(0);
  const [navigationNoticeSeenRev, setNavigationNoticeSeenRev] = useState(0);
  const [deferred, setDeferred] = useState(false);
  useEffect(() => {
    const onSeen = () => setPluginStoreSeenRev((n) => n + 1);
    window.addEventListener(PLUGIN_STORE_SEEN_EVENT, onSeen);
    return () => window.removeEventListener(PLUGIN_STORE_SEEN_EVENT, onSeen);
  }, []);
  useEffect(() => {
    const onSeen = () => setNavigationNoticeSeenRev((n) => n + 1);
    window.addEventListener(NAVIGATION_NOTICE_SEEN_EVENT, onSeen);
    return () => window.removeEventListener(NAVIGATION_NOTICE_SEEN_EVENT, onSeen);
  }, []);
  // Update and store badges only appear in regular navigation, not the AI workspace.
  const showRegularNavNotices = !aiActive;
  const healthQ = useQuery({
    queryKey: queryKeys.health,
    queryFn: () => fetchHealth(),
    refetchIntervalInBackground: false,
    refetchInterval: 15_000,
  });
  const autoUpdateQ = useQuery({
    queryKey: queryKeys.autoUpdate,
    queryFn: fetchWebuiAutoUpdateStatus,
    enabled: showRegularNavNotices,
    refetchIntervalInBackground: false,
    refetchInterval: 60_000,
  });
  const updateCheckQ = useQuery({
    queryKey: queryKeys.updateCheckAll,
    queryFn: () => fetchUpdateCheckAll(),
    staleTime: 60_000,
    // The update page owns this query there so its cache-first read can render first.
    enabled: deferred && showRegularNavNotices && !isNavActive(location.pathname, "/update"),
  });
  const aiInstallQ = useQuery({
    queryKey: queryKeys.aiInstall,
    queryFn: fetchAiInstallStatus,
    enabled: showRegularNavNotices,
    staleTime: 60_000,
  });
  const communityStoreQ = useQuery({
    queryKey: queryKeys.navNotice.communityStore,
    queryFn: () => fetchCommunityPluginStore({ skipAssets: true }),
    refetchIntervalInBackground: false,
    refetchInterval: 180_000,
    staleTime: 120_000,
    retry: 1,
    enabled: deferred && showRegularNavNotices,
  });
  const officialStoreQ = useQuery({
    queryKey: queryKeys.navNotice.officialExtensions,
    queryFn: () => fetchOfficialExtensions({ skipAssets: true }),
    refetchIntervalInBackground: false,
    refetchInterval: 180_000,
    staleTime: 120_000,
    retry: 1,
    enabled: deferred && showRegularNavNotices,
  });
  const updateNotice = useMemo(() => {
    const n =
      (updateCheckQ.data?.webui?.has_update ? 1 : 0) +
      (updateCheckQ.data?.bot?.has_update ? 1 : 0) +
      (aiInstallQ.data?.can_update && aiInstallQ.data.has_update ? 1 : 0) +
      countAvailablePluginUpdates(officialStoreQ.data ?? [], communityStoreQ.data?.plugins ?? []);
    return n > 0 ? `有 ${n} 项可更新` : pendingAutoUpdateLabel(autoUpdateQ.data?.pending_notice);
  }, [aiInstallQ.data, autoUpdateQ.data?.pending_notice, updateCheckQ.data, officialStoreQ.data, communityStoreQ.data]);
  const pluginStoreNotice = useMemo(() => {
    const community = communityStoreQ.data?.plugins || [];
    const official = officialStoreQ.data || [];
    // 两侧目录都拉完再建「已见表」基线，避免先到一侧把另一侧整表标成上新
    if (!communityStoreQ.isFetched || !officialStoreQ.isFetched) {
      return summarizePluginStoreNotice({ catalogIds: [], updateIds: [] }).label;
    }
    const catalogIds = [
      ...community.map((p) => `community:${p.plugin_id}`),
      ...official.map((p) => `official:${String(p.package || "").trim()}`).filter((x) => x !== "official:"),
    ];
    return summarizePluginStoreNotice({ catalogIds, updateIds: [] }).label;
  }, [
    communityStoreQ.data,
    communityStoreQ.isFetched,
    officialStoreQ.data,
    officialStoreQ.isFetched,
    pluginStoreSeenRev,
  ]);
  const navNotices = useMemo(
    () => {
      const notices: Partial<Record<string, string | null>> = {
        "/update": updateNotice,
        "/plugin-store": pluginStoreNotice,
      };
      for (const item of MAIN_NAV_ITEMS) {
        if (item.notice && isNavigationNoticeUnseen(item.notice.key, item.notice.revision)) {
          notices[item.to] = item.notice.label;
        }
      }
      return notices;
    },
    [updateNotice, pluginStoreNotice, navigationNoticeSeenRev],
  );
  const {
    restartBusy,
    restartInProgress,
    restartAvailable,
    shardedRuntime,
    ensureRestartContext,
    restartBot,
    restartConfirmDialog,
  } = useBotSystemRestart();
  const restartSession = useSyncExternalStore(subscribeBotRestartSession, getBotRestartSession, getBotRestartSession);
  const restartActionBusy =
    restartBusy || restartInProgress || restartSession.busy || botRestartInProgress(restartSession);
  const fullRestartLabel = restartActionBusy
    ? "重启中…"
    : shardedRuntime
      ? "重启全部进程"
      : "重启 Bot";

  useEffect(() => {
    currentPath.current = location.pathname;
    setMobileOpen(false);
  }, [location.pathname, location.search]);
  useEffect(() => {
    if (!isNarrow || (!showDock && mobileMenuFromMore)) {
      setMobileOpen(false);
      setMobileMenuFromMore(false);
    }
  }, [isNarrow, showDock, mobileMenuFromMore]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.keyCode === 229 ||
        event.repeat ||
        event.key.toLowerCase() !== "k" ||
        (!event.metaKey && !event.ctrlKey) ||
        event.altKey ||
        event.shiftKey
      ) return;
      if (!quickNavOpen) {
        const editableSelector = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
        const target = event.target;
        const activeElement = document.activeElement;
        if (
          (target instanceof Element && target.closest(editableSelector)) ||
          (activeElement instanceof Element && activeElement.closest(editableSelector)) ||
          document.querySelector('[role="dialog"]:not(.shell-command-nav__content), [role="alertdialog"]')
        ) return;
      }
      event.preventDefault();
      quickNavKeyboard.current = true;
      if (quickNavOpen) {
        setQuickNavOpen(false);
        return;
      }
      quickNavReturnFocusRef.current = document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
      if (mobileOpen) {
        setMobileOpen(false);
        window.requestAnimationFrame(() => setQuickNavOpen(true));
      } else {
        setQuickNavOpen(true);
      }
    }
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [mobileOpen, quickNavOpen]);

  useEffect(() => {
    const item = MAIN_NAV_ITEMS.find((entry) => isNavActive(location.pathname, entry.to));
    if (item?.notice?.seenOn === "route") {
      markNavigationNoticeSeen(item.notice.key, item.notice.revision);
    }
  }, [location.pathname]);

  useEffect(() => {
    const item = activeAiWorkspaceItem(location.pathname, location.search) ?? mainNavItemForPath(location.pathname);
    document.title = isLogErrorsPath(location.pathname) ? "日志报错 · 控制台" : item ? `${item.label} · 控制台` : "控制台";
  }, [location.pathname, location.search]);

  useEffect(() => {
    void ensureRestartContext();
  }, [ensureRestartContext]);

  useEffect(() => {
    prefetchConsoleShell(qc);
  }, [qc]);

  useEffect(() => {
    const id = window.setTimeout(() => setDeferred(true), SHELL_NOTICE_DEFER_MS);
    return () => window.clearTimeout(id);
  }, []);

  const healthSettled = querySettled(healthQ);
  const connOk = Boolean(healthQ.data?.ok) && !healthQ.isError;
  const connPending = !healthSettled;
  const connText = connPending ? "检查连接中" : healthQ.isError ? "连接状态未知" : connOk ? "已连接" : "未连接";
  const connCls = connOk
    ? "shell__sidebar-conn--ok"
    : connPending
      ? "shell__sidebar-conn--pending"
      : "shell__sidebar-conn--err";
  const brandVersionDisplay = useMemo(
    () =>
      consoleResourceVersionLabel(healthQ.data, null, {
        webuiBuildVersion: __WEBUI_VERSION__,
      }),
    [healthQ.data],
  );

  const build = typeof __WEBUI_BUILD__ === "undefined" ? undefined : __WEBUI_BUILD__;
  const versionInfo = { webui: build?.version || brandVersionDisplay, bot: botStartupVersion(healthQ.data),
    webuiCommit: build?.commit, botCommit: healthQ.data?.pallas_commit };

  function toggleCollapsed() {
    const next = !collapsed;
    setSidebarPrefs((prev) => ({ ...prev, sidebarCollapsed: next }));
    writeSidebarCollapsed(next);
  }

  function openMobileMore(trigger: HTMLButtonElement) {
    mobileMenuReturnFocusRef.current = trigger;
    mobileMenuPath.current = currentPath.current;
    setMobileMenuFromMore(true);
    setMobileOpen(true);
  }

  function openQuickNav(trigger: HTMLButtonElement) {
    quickNavReturnFocusRef.current = trigger;
    quickNavKeyboard.current = false;
    setQuickNavOpen(true);
  }

  function selectQuickNavItem(to: string) {
    const target = aiWorkspaceLink(to, location.pathname, location.search, rememberedAiScope);
    prefetchRouteChunk(target);
    navigate(target);
    setQuickNavOpen(false);
  }

  function navigateFromMobileDrawer(to: string) {
    if (to === currentHref) {
      setMobileOpen(false);
      return true;
    }
    if (!hasDirtyDraft) return false;
    mobileRoutePending.current = to;
    setMobileOpen(false);
    return true;
  }

  async function triggerShellRestart(workersOnly = false) {
    if (isNarrow && mobileOpen) {
      mobileRestartPending.current = workersOnly;
      setMobileOpen(false);
      return;
    }
    await restartBot(workersOnly);
  }

  const mainMod =
    location.pathname.startsWith("/logs") || location.pathname.startsWith("/log-errors")
      ? "shell__main-inner--logs"
      : location.pathname.startsWith("/plugin-store")
        ? "shell__main-inner--plugin-store"
        : location.pathname === "/"
          ? "shell__main-inner--home"
          : "shell__main-inner--hub";

  return (
    <AiRememberedScope.Provider value={rememberedAiScope}>
    <TooltipProvider delayDuration={250}>
    <DialogPrimitive.Root
      open={mobileOpen}
      onOpenChange={(open) => {
        if (open) {
          mobileMenuPath.current = location.pathname;
          mobileMenuReturnFocusRef.current = mobileMenuTriggerRef.current;
          setMobileMenuFromMore(false);
        } else if (!mobileMenuFromMore) {
          requestAnimationFrame(() => {
            const trigger = mobileMenuTriggerRef.current;
            if (mobileMenuPath.current === currentPath.current && trigger?.isConnected) {
              trigger.focus({ preventScroll: true });
            }
          });
        }
        setMobileOpen(open);
      }}
    >
    <div className={cn("shell", collapsed && !isNarrow && "shell--sidebar-collapsed")}
      data-sidebar-layout={sidebarPrefs.sidebarLayout} data-sidebar-width={sidebarPrefs.sidebarWidth}>
      {restartConfirmDialog}
      <div className="shell__bg" aria-hidden><ConsoleWallpaper /></div>

      {isNarrow ? (
        <div className="shell__mobile-topbar">
          <DialogPrimitive.Trigger asChild>
            <button ref={mobileMenuTriggerRef} type="button" className="shell__mobile-topbar-btn shell__mobile-topbar-menu" aria-label="打开菜单">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          </DialogPrimitive.Trigger>
          <div className="shell__mobile-topbar-brand">
            <img className="shell__mobile-topbar-mark" src={brandMarkUrl} alt="" width={28} height={28} />
            <div className="shell__brand-title-row shell__mobile-topbar-title-row">
              <span className="shell__mobile-topbar-title">Pallas-Bot</span>
              <MobileVersionBadge {...versionInfo} />
            </div>
          </div>
          {!showDock ? (
            <button type="button" className="shell__mobile-topbar-btn" aria-label="全局搜索" onClick={(event) => openQuickNav(event.currentTarget)}>
              <Search width={20} height={20} aria-hidden />
            </button>
          ) : null}
        </div>
      ) : null}

      <aside className="shell__sidebar" aria-hidden={isNarrow || undefined}>
        <div className={cn("shell__sidebar-top", collapsed && !isNarrow && "shell__sidebar-top--collapsed")}>
          <div className="shell__brand">
            {collapsed && !isNarrow ? (
              <div className="shell__brand-slot shell__brand-slot--avatar">
                <div className="shell__brand-mark-wrap" title={connText}>
                  <img className="shell__brand-mark" src={brandMarkUrl} alt="" width={28} height={28} decoding="async" />
                  <span
                    className={cn("shell__sidebar-conn shell__sidebar-conn--brand shell__sidebar-conn--collapsed-dot", connCls)}
                    aria-label={connText}
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="shell__brand-mark-wrap">
                  <img className="shell__brand-mark" src={brandMarkUrl} alt="" width={44} height={44} decoding="async" />
                </div>
                <div className="shell__brand-main">
                  <div className="shell__brand-title-row">
                    <div className="shell__title">PBWebUI</div>
                  </div>
                  <div className="shell__brand-meta">
                    <StatusTone
                      className="shell__sidebar-conn shell__sidebar-conn--brand"
                      presentation="outline"
                      pending={connPending}
                      ok={connOk}
                      offLabel={connText}
                    />
                  </div>
                </div>
              </>
            )}
            {!isNarrow ? (
              <button
                key="sidebar-toggle"
                type="button"
                className={cn("shell__brand-collapse", collapsed ? "shell__brand-expand" : "shell__brand-collapse--edge")}
                aria-label={collapsed ? "展开侧边栏" : "收起侧边栏"}
                aria-expanded={!collapsed}
                aria-controls="desktop-sidebar-navigation"
                title={collapsed ? "展开侧边栏" : "收起侧边栏"}
                onClick={toggleCollapsed}
              >
                {collapsed ? <PanelLeftOpen className="shell__brand-collapse-ico" size={16} aria-hidden /> : <PanelLeftClose className="shell__brand-collapse-ico" size={16} aria-hidden />}
              </button>
            ) : null}
          </div>
        </div>

        {sidebarPrefs.workspaceSwitchMode !== "bottom" ? <div className="shell__workspace-switch-slot">{workspaceSwitch}</div> : null}
        <div className="shell__nav-clip">
          <nav id="desktop-sidebar-navigation" className="shell__nav" aria-label={isAiWorkspace(location.pathname) ? "AI 工作区" : "主导航"}>
            <NavTree railCollapsed={collapsed && !isNarrow} navNotices={navNotices} />
          </nav>
        </div>

        <div className="shell__sidebar-tools">
          {sidebarPrefs.workspaceSwitchMode === "bottom" ? workspaceSwitch : null}
          <button
            ref={desktopQuickNavTriggerRef}
            type="button"
            className="shell__quick-nav-trigger"
            aria-label="打开快速导航"
            title="快速导航 · Ctrl/Cmd+K"
            onClick={(event) => openQuickNav(event.currentTarget)}
          >
            <Search className="shell__quick-nav-icon" width={16} height={16} aria-hidden />
            <span>全局搜索</span>
            <kbd aria-hidden>⌘ / Ctrl K</kbd>
          </button>
          {restartAvailable ? (
            <div className="shell__sidebar-restart-group">
              {shardedRuntime ? (
                <button
                  type="button"
                  className="shell__sidebar-restart"
                  title="重启 Worker"
                  aria-label="重启 Worker"
                  disabled={restartActionBusy}
                  onClick={() => void triggerShellRestart(true)}
                >
                  <RotateCw className="shell__ico" aria-hidden />
                  <span className="shell__sidebar-restart-label">重启 Worker</span>
                </button>
              ) : null}
              <button
                type="button"
                className="shell__sidebar-restart"
                title={fullRestartLabel}
                aria-label={fullRestartLabel}
                disabled={restartActionBusy}
                onClick={() => void triggerShellRestart(false)}
              >
                <RotateCcw className="shell__ico" aria-hidden />
                <span className="shell__sidebar-restart-label">{fullRestartLabel}</span>
              </button>
            </div>
          ) : null}
          <button type="button" className="shell__sidebar-exit" title="退出控制台" aria-label="退出控制台" onClick={logout}>
            <LogOut className="shell__ico" aria-hidden />
            <span className="shell__sidebar-exit-label">退出</span>
          </button>
        </div>

        <div className="shell__sidebar-bottom">
          <footer className="shell__foot">
            <nav className="shell__foot-links" aria-label="外部链接">
              {PALLAS_SHELL_EXTERNAL_LINKS.map((item, index) => (
                <Fragment key={item.href}>
                  {index > 0 ? (
                    <span className="shell__foot-sep" aria-hidden>
                      {" "}
                      ·{" "}
                    </span>
                  ) : null}
                  <a
                    className="shell__foot-link"
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {item.label}
                  </a>
                </Fragment>
              ))}
            </nav>
            <div className="shell__foot-copy">
              © PallasBot · <a className="shell__foot-link" href="https://hyperos.mi.com/font/zh/" target="_blank" rel="noreferrer">MiSans 字体来源</a>
            </div>
          </footer>
        </div>
      </aside>

      {isNarrow ? (
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="shell-mobile-nav__backdrop" />
          <DialogPrimitive.Content
            className="shell-mobile-nav"
            style={{ pointerEvents: "none" }}
            onCloseAutoFocus={(event) => {
              if (mobileRoutePending.current !== null) {
                const to = mobileRoutePending.current;
                mobileRoutePending.current = null;
                event.preventDefault();
                (mobileMenuReturnFocusRef.current ?? mobileMenuTriggerRef.current)?.focus({ preventScroll: true });
                requestAnimationFrame(() => navigate(to));
                return;
              }
              // A restart must begin only after the mobile drawer has released its modal layer.
              if (mobileRestartPending.current !== null) {
                const workersOnly = mobileRestartPending.current;
                mobileRestartPending.current = null;
                event.preventDefault();
                (mobileMenuReturnFocusRef.current ?? mobileMenuTriggerRef.current)?.focus({ preventScroll: true });
                requestAnimationFrame(() => void restartBot(workersOnly));
                return;
              }
              // Keep Radix's normal trigger behavior for the top bar, restore More explicitly.
              if (!mobileMenuFromMore) return;
              event.preventDefault();
              if (mobileMenuPath.current !== currentPath.current) return;
              const trigger = mobileMenuReturnFocusRef.current;
              if (trigger?.isConnected) trigger.focus({ preventScroll: true });
              if (document.activeElement !== trigger) {
                mobileMenuTriggerRef.current?.focus({ preventScroll: true });
              }
            }}
          >
            <DialogPrimitive.Title className="sr-only">主导航</DialogPrimitive.Title>
            <aside className="shell-mobile-nav__panel">
            <div className="shell-mobile-nav__head">
              <div className="shell-mobile-nav__brand-block">
                <div className="shell__brand-mark-wrap">
                  <img className="shell__brand-mark" src={brandMarkUrl} alt="" width={44} height={44} />
                </div>
                <div className="shell-mobile-nav__brand-text">
                  <div className="shell__brand-title-row">
                    <span className="shell-mobile-nav__brand">PBWebUI</span>
                  </div>
                  <div className="shell__brand-meta shell__brand-meta--mobile">
                    <StatusTone
                      className="shell__sidebar-conn shell__sidebar-conn--brand"
                      presentation="outline"
                      pending={connPending}
                      ok={connOk}
                      offLabel={connText}
                    />
                  </div>
                </div>
              </div>
              <DialogPrimitive.Close asChild>
                <button type="button" className="shell-mobile-nav__close" aria-label="关闭菜单">
                  <X className="size-4" aria-hidden />
                </button>
              </DialogPrimitive.Close>
            </div>
            <div className="shell__workspace-switch-slot shell__workspace-switch-slot--mobile">{workspaceSwitch}</div>
            {mobileMenuFromMore && PLUGINS_NAV_ITEM ? (
              <div className="shell-mobile-nav__shortcut">
                <NavItemLink item={PLUGINS_NAV_ITEM} linkClass="shell-mobile-nav__link" notices={navNotices} onNavigate={navigateFromMobileDrawer} />
              </div>
            ) : null}
            {mobileMenuFromMore && aiActive && LOGS_NAV_ITEM ? (
              <div className="shell-mobile-nav__shortcut">
                <NavItemLink item={LOGS_NAV_ITEM} linkClass="shell-mobile-nav__link" notices={navNotices} onNavigate={navigateFromMobileDrawer} />
              </div>
            ) : null}
            <nav className="shell-mobile-nav__links" aria-label={isAiWorkspace(location.pathname) ? "AI 工作区" : "主导航"}>
              <NavTree mobile navNotices={navNotices} hidePinnedPlugins={mobileMenuFromMore} onNavigate={navigateFromMobileDrawer} />
            </nav>
            <div className="shell-mobile-nav__tools">
              <button type="button" className="shell__quick-nav-trigger" aria-label="打开快速导航"
                onClick={() => {
                  quickNavKeyboard.current = false;
                  quickNavReturnFocusRef.current = mobileMenuReturnFocusRef.current ?? mobileMenuTriggerRef.current;
                  setMobileOpen(false);
                  window.requestAnimationFrame(() => setQuickNavOpen(true));
                }}>
                <Search className="shell__quick-nav-icon" width={16} height={16} aria-hidden />
                <span>全局搜索</span>
              </button>
              {restartAvailable ? (
                <>
                  {shardedRuntime ? (
                    <button
                      type="button"
                      className="shell__sidebar-restart shell__sidebar-restart--mobile"
                      disabled={restartActionBusy}
                      onClick={() => void triggerShellRestart(true)}
                    >
                      <RotateCw className="shell__ico" aria-hidden />
                      重启 Worker
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="shell__sidebar-restart shell__sidebar-restart--mobile"
                    disabled={restartActionBusy}
                    onClick={() => void triggerShellRestart(false)}
                  >
                    <RotateCcw className="shell__ico" aria-hidden />
                    {fullRestartLabel}
                  </button>
                </>
              ) : null}
              <button type="button" className="shell__sidebar-exit shell__sidebar-exit--mobile" onClick={logout}>
                <LogOut className="shell__ico" aria-hidden />
                退出控制台
              </button>
            </div>
            <nav className="shell-mobile-nav__external" aria-label="外部链接">
              {PALLAS_SHELL_EXTERNAL_LINKS.map((item, index) => (
                <Fragment key={item.href}>
                  {index > 0 ? (
                    <span className="shell__foot-sep" aria-hidden>
                      {" "}
                      ·{" "}
                    </span>
                  ) : null}
                  <a
                    className="shell-mobile-nav__external-link"
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {item.label}
                  </a>
                </Fragment>
              ))}
            </nav>
            </aside>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      ) : null}

      <div className="shell__main">
        <div className={cn("shell__main-inner", mainMod, location.pathname !== "/" && "surface-foundation-page")}>
            {/* Show the new route’s loading state rather than the old page under the new URL.
                Query-only changes preserve in-page editors and selected tabs. */}
            <PageRouteErrorBoundary>
              <Suspense key={location.pathname} fallback={<ConsolePageSkeleton panels={3} />}>
                <Outlet />
              </Suspense>
            </PageRouteErrorBoundary>
        </div>
      </div>
      {showDock ? (
        <MobileTabBar navNotices={navNotices} menuOpen={mobileOpen} onOpenMore={openMobileMore} onOpenSearch={openQuickNav} />
      ) : null}
      <ConsoleToastHost />
      <BotRestartProgressDialog />
    </div>
    <DialogPrimitive.Root open={quickNavOpen} onOpenChange={setQuickNavOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="shell-command-nav__overlay" />
        <DialogPrimitive.Content
          className="shell-command-nav__content"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            quickNavSearchRef.current?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            window.requestAnimationFrame(() => {
              const target = quickNavReturnFocusRef.current;
              const fallback = isNarrow ? mobileMenuTriggerRef.current : desktopQuickNavTriggerRef.current;
              const restoreTo = target?.isConnected ? target : fallback;
              restoreTo?.focus({ preventScroll: true });
            });
          }}
        >
          <DialogPrimitive.Title className="sr-only">全局搜索</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">执行快捷操作，搜索页面、插件或配置项</DialogPrimitive.Description>
          <Command label="全局搜索" shouldFilter={false}>
            <div className="shell-command-nav__search-row">
              <CommandInput ref={quickNavSearchRef} className="shell-command-nav__search-field" placeholder="搜索操作、页面、插件或配置…" autoFocus
                value={quickNavQuery} onValueChange={setQuickNavQuery} />
              <DialogPrimitive.Close asChild>
                <button ref={quickNavCloseRef} type="button" aria-label="关闭全局搜索" className="shell__mobile-topbar-btn">
                  <X className="size-4" aria-hidden />
                </button>
              </DialogPrimitive.Close>
            </div>
            <CommandList className="shell-command-nav__list">
              {quickActions.length > 0 && <CommandGroup heading="快捷操作">
                {quickActions.map(action => (
                  <CommandItem key={action.label} value={`action:${action.label}`} onSelect={() => {
                    if ("to" in action) return selectQuickNavItem(action.to);
                    writePrefs({ theme: action.theme });
                    setQuickNavOpen(false);
                  }}>
                    {action.label}
                  </CommandItem>
                ))}
              </CommandGroup>}
              {quickPages.length > 0 && <CommandGroup heading="页面">
                {quickPages.map((item) => {
                  const Icon = item.icon;
                  return (
                    <CommandItem key={item.to} value={`page:${item.to}`} onSelect={() => selectQuickNavItem(item.to)}>
                      <Icon className="shell-command-nav__item-icon" aria-hidden />
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      <span className="shell-command-nav__item-section">{item.section}</span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>}
              {quickPlugins.length > 0 && <CommandGroup heading="已安装插件">
                {quickPlugins.map(item => (
                  <CommandItem key={item.name} value={`plugin:${item.name}`} onSelect={() => selectQuickNavItem(item.to)}>
                    <span className="min-w-0 break-all">{item.label}</span>
                    {item.name !== item.label && <span className="shell-command-nav__item-section max-w-[45%] break-all">{item.name}</span>}
                  </CommandItem>
                ))}
              </CommandGroup>}
              {quickNavQuery.trim() && (pluginCatalog.isPending || pluginCatalog.isError) && (
                <p role="status" className="px-3 py-2 text-xs text-muted-foreground">
                  {pluginCatalog.isPending ? "正在读取插件…" : "插件列表暂不可用"}
                </p>
              )}
              {quickConfigs.length > 0 && <CommandGroup heading={`配置 · ${quickConfigs.length}`}>
                {quickConfigs.length > CONFIG_RESULT_LIMIT && <p role="status" className="px-3 py-2 text-xs text-muted-foreground">仅显示前 {CONFIG_RESULT_LIMIT} 项，继续输入关键词缩小范围</p>}
                {quickConfigs.slice(0, CONFIG_RESULT_LIMIT).map((item) => <CommandItem key={`${item.source}:${item.name}`} value={`config:${item.source}:${item.name}`} onSelect={() => selectQuickNavItem(item.to)}>
                  <Settings2 className="shell-command-nav__item-icon" aria-hidden />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate">{item.label}</span>
                    <span className="truncate text-xs text-muted-foreground">{item.location}</span>
                  </span>
                </CommandItem>)}
              </CommandGroup>}
              {quickNavQuery.trim() && (quickNavIndex.isPending || quickNavIndex.isError || quickNavIndex.data === null || quickNavIndex.data?.complete === false) ?
                <p role="status" className="px-3 py-2 text-xs text-muted-foreground">
                  {quickNavIndex.isPending ? "正在读取配置…" : quickNavIndex.isError ? "配置索引暂不可用" : quickNavIndex.data === null ? "当前 Bot 不支持配置搜索" : "部分插件配置暂未纳入索引"}
                </p> : null}
              {!quickActions.length && !quickPages.length && !quickPlugins.length && !quickConfigs.length && !quickNavIndex.isPending && !pluginCatalog.isPending && <CommandEmpty>没有匹配结果</CommandEmpty>}
            </CommandList>
            <div className="shell-command-nav__foot" aria-hidden>
              <span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>
              <span><kbd>Enter</kbd> 打开</span>
              <span><kbd>Esc</kbd> 关闭</span>
            </div>
          </Command>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
    </DialogPrimitive.Root>
    </TooltipProvider>
    </AiRememberedScope.Provider>
  );
}
