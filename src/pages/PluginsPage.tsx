import ConsolePagerBar from "@/components/ConsolePagerBar";
import { useConsoleLocalPager } from "@/hooks/useConsoleLocalPager";
import { slicePage } from "@/utils/paginate";
import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Boxes, Cpu, FolderOpen, Globe, Puzzle, Search, Tags, Users } from "lucide-react";
import {
  fetchCommunityPluginStore,
  fetchOfficialExtensions,
  fetchPlugins,
} from "@/api/console";
import { fetchPluginsGlobalDisable } from "@/api/fullConsole";
import type { OfficialExtensionRow, PluginRow } from "@/api/console";
import {
  PLUGIN_LIST_CATEGORY_TABS,
  groupPluginsBySource,
  pluginCategory,
  type PluginCategory,
} from "@/utils/pluginCategory";
import ChromeField, { ChromeOptionLabel } from "@/components/ChromeField";
import ChromeTools, { CHROME_SEARCH_INPUT, CHROME_SELECT_TRIGGER } from "@/components/ChromeTools";
import PluginCatalogCard from "@/components/PluginCatalogCard";
import PluginConfigDialog from "@/components/PluginConfigDialog";
import PluginUninstallDialog from "@/components/PluginUninstallDialog";
import PageMasthead from "@/components/PageMasthead";
import RefreshIconButton from "@/components/RefreshIconButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { pluginDisplaySubtitle, pluginDisplayTitle, pluginResolvedId } from "@/utils/pluginDisplayMeta";
import "./plugins-list.css";
import { usePluginFavorites } from "@/hooks/usePluginFavorites";
import {
  buildPluginIconMap,
  resolvePluginIconForRow,
} from "@/utils/pluginIconUrl";

export default function PluginsPage() {
  const { name: routeName } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { favorites, toggleFavorite } = usePluginFavorites();
  const queryClient = useQueryClient();
  const forcePluginFetch = useRef(false);
  const catalogRef = useRef<HTMLElement>(null);
  const favoriteFocus = useRef<{ name: string; origin: "favorite" | "menu"; keyboard: boolean } | null>(null);
  const searchParams = new URLSearchParams(location.search);
  const q = searchParams.get("q") || "";
  const rawCategory = searchParams.get("category");
  const categories = new Set<string>(PLUGIN_LIST_CATEGORY_TABS.map((tab) => tab.id));
  const activeCategory: PluginCategory | "all" =
    rawCategory && categories.has(rawCategory as PluginCategory | "all")
      ? (rawCategory as PluginCategory | "all")
      : "all";
  const [uninstallRow, setUninstallRow] = useState<PluginRow | null>(null);

  const pluginsQ = useQuery<PluginRow[]>({
    queryKey: ["plugins"],
    queryFn: () => fetchPlugins({ bypassCache: forcePluginFetch.current }),
  });
  const officialQ = useQuery<OfficialExtensionRow[]>({
    queryKey: ["official-extensions"],
    queryFn: () => fetchOfficialExtensions(),
  });
  const communityQ = useQuery({
    queryKey: ["community-store"],
    queryFn: () => fetchCommunityPluginStore().catch(() => ({ plugins: [] })),
  });
  const globalDisableQ = useQuery({
    queryKey: ["plugins-global-disable"],
    queryFn: fetchPluginsGlobalDisable,
  });

  const selectedPluginName = (routeName || "").trim();
  const configDialogOpen = Boolean(selectedPluginName);

  function updateFilter(name: "q" | "category" | "reset", value = "") {
    const next = new URLSearchParams(location.search);
    if (name === "reset") {
      next.delete("q");
      next.delete("category");
    } else if (!value || (name === "category" && value === "all")) next.delete(name);
    else next.set(name, value);
    const search = next.toString();
    navigate(
      {
        pathname: location.pathname,
        search: search ? `?${search}` : "",
        hash: location.hash,
      },
      { replace: true },
    );
  }

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const category = params.get("category");
    if (category == null || (categories.has(category as PluginCategory | "all") && category !== "all")) return;
    params.delete("category");
    const search = params.toString();
    navigate(
      {
        pathname: location.pathname,
        search: search ? `?${search}` : "",
        hash: location.hash,
      },
      { replace: true },
    );
  }, [location.hash, location.pathname, location.search, navigate]);

  const iconByPlugin = useMemo(() => {
    const meta = (communityQ.data as { meta?: { updated_at?: unknown } } | undefined)?.meta;
    const indexUpdatedAt = typeof meta?.updated_at === "string" ? meta.updated_at.trim() : undefined;
    return buildPluginIconMap(officialQ.data || [], communityQ.data?.plugins, { indexUpdatedAt });
  }, [officialQ.data, communityQ.data]);

  const sortedPlugins = useMemo(() => {
    const rows = [...((pluginsQ.data || []) as PluginRow[])];
    const pinAfterFavorites = (row: PluginRow) => {
      const id = (row.name || "").trim().toLowerCase();
      return id === "pb_core" ? 1 : 2;
    };
    rows.sort((a, b) => {
      const fa = favorites.has(pluginResolvedId(a)) ? 0 : 1;
      const fb = favorites.has(pluginResolvedId(b)) ? 0 : 1;
      if (fa !== fb) return fa - fb;
      if (fa === 1) {
        const pa = pinAfterFavorites(a);
        const pb = pinAfterFavorites(b);
        if (pa !== pb) return pa - pb;
      }
      const na = (a.metadata?.name || a.name).toLowerCase();
      const nb = (b.metadata?.name || b.name).toLowerCase();
      return na.localeCompare(nb, "zh-CN");
    });
    return rows;
  }, [pluginsQ.data, favorites]);

  const pluginChoices = useMemo(() => sortedPlugins.map((row) => ({
    id: row.name,
    label: pluginDisplayTitle(row),
    module: row.module,
    iconUrl: resolvePluginIconForRow(row, iconByPlugin),
  })), [sortedPlugins, iconByPlugin]);

  const filtered = useMemo(() => {
    const official = officialQ.data || [];
    const s = q.trim().toLowerCase();
    const cat = activeCategory;
    return sortedPlugins.filter((p) => {
      if (cat !== "all" && pluginCategory(p, official) !== cat) return false;
      if (!s) return true;
      return [pluginDisplayTitle(p), pluginDisplaySubtitle(p), p.name, p.module, p.metadata?.description]
        .some((value) => value?.toLowerCase().includes(s));
    });
  }, [sortedPlugins, officialQ.data, q, activeCategory]);

  const groupedPlugins = useMemo(
    () => groupPluginsBySource(filtered, favorites, officialQ.data),
    [filtered, favorites, officialQ.data],
  );

  const pager = useConsoleLocalPager(filtered.length, JSON.stringify([activeCategory, q.trim()]));
  const pageRows = new Set(slicePage(groupedPlugins.flatMap(({ rows }) => rows), pager.page, pager.pageSize));
  const pageGroups = groupedPlugins.map(group => ({
    ...group, total: group.rows.length, rows: group.rows.filter(row => pageRows.has(row)),
  })).filter(group => group.rows.length > 0);

  const updates = new Set([
    ...(officialQ.data ?? []).filter((row) => row.has_update).flatMap((row) => [row.package, ...(row.plugin_ids ?? [])]),
    ...(communityQ.data?.plugins ?? []).filter((row) => row.has_update).map((row) => row.plugin_id),
  ]);
  const eagerIcons = new Set(groupedPlugins.flatMap(({ rows }) => rows.slice(0, 4)).slice(0, 4).map(({ name }) => name));

  useLayoutEffect(() => {
    const restore = favoriteFocus.current;
    favoriteFocus.current = null;
    if (!restore) return;
    const row = Array.from(catalogRef.current?.querySelectorAll<HTMLElement>("[data-plugin-route-name]") ?? [])
      .find((candidate) => candidate.dataset.pluginRouteName === restore.name);
    const control = row?.querySelector<HTMLButtonElement>(
      restore.origin === "favorite" ? ".plugin-manage-row__favorite" : ".plugin-manage-row__menu-slot button",
    );
    control?.focus({ preventScroll: !restore.keyboard });
  }, [favorites]);

  const selectedPluginRow = useMemo(
    () => (pluginsQ.data || []).find((p) => p.name === selectedPluginName) ?? null,
    [pluginsQ.data, selectedPluginName],
  );


  useEffect(() => {
    if (!selectedPluginName || pluginsQ.isLoading) return;
    if (!sortedPlugins.some((p) => p.name === selectedPluginName)) {
      navigate({ pathname: "/plugins", search: location.search, hash: location.hash }, { replace: true });
    }
  }, [selectedPluginName, sortedPlugins, pluginsQ.isLoading, location.search, location.hash, navigate]);

  function selectPlugin(pluginName: string, replace = false) {
    if (selectedPluginName === pluginName && configDialogOpen) return;
    navigate({ pathname: `/plugins/${encodeURIComponent(pluginName)}`, search: location.search, hash: location.hash }, { replace });
  }

  function closeConfigDialog() {
    if (selectedPluginName) {
      navigate({ pathname: "/plugins", search: location.search, hash: location.hash }, { replace: true });
    }
  }

  async function refreshPlugins() {
    forcePluginFetch.current = true;
    try {
      const result = await pluginsQ.refetch();
      if (result.data) {
        queryClient.setQueryData(["plugins-catalog"], result.data);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["plugin-row"] }),
          queryClient.invalidateQueries({ queryKey: ["home-overview"] }),
        ]);
      }
    } finally {
      forcePluginFetch.current = false;
    }
  }

  return (
    <div className="plugins-page plugins-page--hub console-hub-page page-viewport-chain">
      <div className="plugins-page__body page-viewport">
        <PageMasthead
          title="插件管理"
          responsiveActions
          actions={
            <RefreshIconButton busy={pluginsQ.isFetching} showLabel onClick={refreshPlugins} />
          }
        />

        <ChromeTools wrapOnNarrow>
          <div className="relative min-w-[8rem] flex-1">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 z-[1] size-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              strokeWidth={1.75}
              aria-hidden
            />
            <Input
              type="search"
              className={CHROME_SEARCH_INPUT}
              placeholder="搜索插件名、模块或说明"
              aria-label="搜索插件"
              autoComplete="off"
              value={q}
              onChange={(e) => updateFilter("q", e.target.value)}
            />
          </div>
          <ChromeField label="分类" icon={Tags}>
            <Select
              value={activeCategory}
              onValueChange={(v) => updateFilter("category", v)}
            >
              <SelectTrigger
                className={cn(CHROME_SELECT_TRIGGER, "whitespace-nowrap [&>span]:whitespace-nowrap")}
                aria-label="插件分类"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end" className="min-w-[8.5rem]">
                {PLUGIN_LIST_CATEGORY_TABS.map((tab) => (
                  <SelectItem key={tab.id} value={tab.id}>
                    <ChromeOptionLabel
                      icon={
                        tab.id === "all"
                          ? Globe
                          : tab.id === "core"
                            ? Cpu
                          : tab.id === "official"
                            ? Puzzle
                            : tab.id === "community"
                              ? Users
                              : tab.id === "nonebot"
                                ? Boxes
                                : FolderOpen
                      }
                    >
                      {tab.label}
                    </ChromeOptionLabel>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </ChromeField>
        </ChromeTools>

      <div className="page-viewport__body">
        {pluginsQ.isError ? (
          <p role="alert" className="alert alert--err text-sm">{pluginsQ.data ? "刷新失败，仍显示上次的插件列表" : "加载失败"}：{(pluginsQ.error as Error).message}</p>
        ) : null}

        <section ref={catalogRef} className="plugins-page__catalog" aria-labelledby="plugin-list-heading">
          <div className="plugins-page__catalog-hd">
            <h2 id="plugin-list-heading" className="plugins-page__catalog-title">插件列表</h2>
            {pluginsQ.data ? <span className="muted plugins-page__catalog-count">
              {filtered.length < pluginsQ.data.length && `匹配 ${filtered.length} 个 · `}
              共 {pluginsQ.data.length} 个
            </span> : null}
          </div>

          {pluginsQ.isLoading ? (
            <ConsoleBlockSkeleton lines={5} label="加载插件列表" />
          ) : pluginsQ.isError && !pluginsQ.data ? null : filtered.length === 0 ? (
            <div className="plugins-page__empty flex flex-wrap items-center justify-center gap-2">
              <span role="status" className="muted">{pluginsQ.data?.length ? "没有符合当前筛选条件的插件" : "暂无插件"}</span>
              {Boolean(pluginsQ.data?.length) && (
                <Button type="button" variant="outline" size="sm" onClick={() => updateFilter("reset")}>重置筛选</Button>
              )}
            </div>
          ) : (
            <div className="plugin-manage-groups">
              {pageGroups.map(({ id, label, rows, total }) => (
                <section className="plugin-manage-group" key={id} aria-labelledby={`plugin-group-${id}`}>
                  <header className={activeCategory === "all" || groupedPlugins.length > 1 ? "plugin-manage-group__header" : "sr-only"}>
                    <h3 id={`plugin-group-${id}`}>{label}</h3>
                    <span className="plugin-manage-group__count">{rows.length === total ? total : `${rows.length} / ${total}`} 个</span>
                  </header>
                  <ul className="plugin-manage-list" role="list" aria-labelledby={`plugin-group-${id}`}>
                    {rows.map((p) => (
                      <PluginCatalogCard
                        key={`${p.module}:${p.name}`}
                        plugin={p}
                        hasUpdate={updates.has(p.name) || updates.has(pluginResolvedId(p))}
                        iconUrl={resolvePluginIconForRow(p, iconByPlugin)}
                        iconLoading={eagerIcons.has(p.name) ? "eager" : "lazy"}
                        active={selectedPluginName === p.name && configDialogOpen}
                        isFavorite={favorites.has(pluginResolvedId(p))}
                        onToggleFavorite={(origin) => {
                          favoriteFocus.current = { name: p.name, origin, keyboard: Boolean(document.activeElement?.matches(":focus-visible")) };
                          toggleFavorite(pluginResolvedId(p));
                        }}
                        globalDisableRevision={globalDisableQ.data?.revision}
                        onSelect={() => selectPlugin(p.name)}
                        onUninstall={() => setUninstallRow(p)}
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
          {filtered.length > 20 && <ConsolePagerBar {...pager} unit="个" />}
        </section>
      </div>
      </div>

      <PluginConfigDialog
        open={configDialogOpen}
        pluginName={selectedPluginName}
        pluginRow={selectedPluginRow}
        officialExtensions={officialQ.data || []}
        communityPlugins={communityQ.data?.plugins || []}
        closeHandledByNavigation
        pluginChoices={pluginChoices}
        onSwitchPlugin={(id) => selectPlugin(id, true)}
        onClose={closeConfigDialog}
      />

      <PluginUninstallDialog
        open={Boolean(uninstallRow)}
        pluginRow={uninstallRow}
        onClose={() => setUninstallRow(null)}
        onUninstalled={() => {
          void pluginsQ.refetch();
          void officialQ.refetch();
          void communityQ.refetch();
        }}
      />
    </div>
  );
}
