import { useId, useState, type MouseEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Ellipsis, LockKeyhole, Settings2, Star } from "lucide-react";
import { axiosErrorDetail } from "@/api/http";
import { repairPluginDependencies } from "@/api/consoleApi";
import { putPluginGovernance } from "@/api/fullConsole";
import type { PluginRow } from "@/api/pallasTypes";
import {
  pluginDisplayDescription,
  pluginDisplaySubtitle,
  pluginDisplayTitle,
  pluginResolvedId,
} from "@/utils/pluginDisplayMeta";
import {
  pluginLoadBadgeText,
  pluginLoadProcessTags,
  pluginLoadWhere,
} from "@/utils/pluginLoadRoleLabel";
import {
  pluginSourceDir,
  pluginSourceLabel,
  pluginVersionLabel,
} from "@/utils/pluginSourceLabel";
import PluginIcon from "@/components/PluginIcon";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import { pushConsoleToast } from "@/utils/consoleToast";
import { cn } from "@/lib/utils";
import { invalidatePluginCatalogQueries } from "@/utils/catalogQueryInvalidation";

type Props = {
  plugin: PluginRow;
  iconUrl?: string | null;
  iconLoading?: "eager" | "lazy";
  active?: boolean;
  isFavorite: boolean;
  onToggleFavorite: (origin: "favorite" | "menu") => void;
  /** 全局禁用名单 revision，用于乐观并发控制 */
  globalDisableRevision?: string;
  onSelect: () => void;
  onUninstall?: () => void;
};

function notifyOk(message: string) {
  pushConsoleToast(message, "ok");
}

function notifyErr(message: string) {
  pushConsoleToast(message || "操作失败", "err");
}

export default function PluginCatalogCard({
  plugin,
  iconUrl,
  iconLoading,
  active,
  isFavorite,
  onToggleFavorite,
  globalDisableRevision,
  onSelect,
  onUninstall,
}: Props) {
  const titleId = useId();
  const switchNoteId = useId();
  const [confirmingDisable, setConfirmingDisable] = useState(false);
  const qc = useQueryClient();
  const { confirm, confirmDialog } = useConsoleConfirm();

  const title = pluginDisplayTitle(plugin);
  const subtitle = pluginDisplaySubtitle(plugin);
  const description = pluginDisplayDescription(plugin);
  const showDescription = description && description !== title && description !== subtitle;
  const pluginIdValue = pluginResolvedId(plugin);
  const loadProcessTags = pluginLoadProcessTags(plugin);
  const loadBadge = pluginLoadBadgeText(plugin);
  const loadWhere = pluginLoadWhere(plugin);
  const sourceLabel = pluginSourceLabel(plugin.plugin_source);
  const versionLabel = pluginVersionLabel(plugin);
  const depsMissing = plugin.deps_missing ?? [];
  const globallyDisabled = Boolean(plugin.globally_disabled);
  const hasWarning = Boolean(loadBadge || depsMissing.length);
  const hasUninstall = Boolean(plugin.uninstallable && onUninstall);
  const disableProtected = Boolean(plugin.global_disable_protected);
  const uninstallLabel = plugin.uninstall_kind === "dir" || plugin.uninstall_kind === "community" ? "删除" : "卸载";

  const repair = useMutation({
    mutationFn: () => repairPluginDependencies(pluginIdValue, depsMissing),
    onSuccess: () => notifyOk("依赖已补齐。请重启 Bot 加载插件。"),
    onError: (error) => notifyErr(axiosErrorDetail(error)),
    onSettled: () => invalidatePluginCatalogQueries(qc),
  });

  async function confirmRepair() {
    if (repair.isPending) return;
    if (await confirm({
      title: `修复「${title}」的依赖`,
      subtitle: `将安装或调整以下依赖：${depsMissing.join("、")}`,
      warnings: ["仅对可信插件执行。依赖版本变化可能影响其他插件；不会更新插件源码或自动重启 Bot。"],
      confirmLabel: "确认安装",
    })) repair.mutate();
  }

  const toggleDisable = useMutation({
    mutationFn: (next: boolean) =>
      putPluginGovernance(plugin.name, {
        global_disable: next,
        global_disable_revision: globalDisableRevision,
      }),
    onSuccess: async () => {
      notifyOk(globallyDisabled ? "已启用插件" : "已禁用插件");
      await Promise.all([
        invalidatePluginCatalogQueries(qc),
        qc.invalidateQueries({ queryKey: ["plugins-global-disable"] }),
      ]);
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });

  async function setPluginEnabled(enabled: boolean) {
    const next = !enabled;
    if (disableProtected || toggleDisable.isPending || confirmingDisable || next === globallyDisabled) return;
    if (next) {
      setConfirmingDisable(true);
      const ok = await confirm({
        title: "禁用此插件",
        subtitle: `确定全局禁用「${title}」？`,
        warnings: ["所有实例、所有群都不会再运行此插件；白名单群除外。"],
        confirmLabel: "禁用",
      }).finally(() => setConfirmingDisable(false));
      if (!ok) return;
    }
    toggleDisable.mutate(next);
  }

  function openFromRow(event: MouseEvent<HTMLLIElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const target = event.target;
    // Portaled menus can still bubble through React; only the row's own passive content opens the editor.
    if (!(target instanceof Element) || !event.currentTarget.contains(target) ||
        target.closest(".plugin-manage-row__actions, button, a, label, input, select, textarea")) return;
    const selection = window.getSelection();
    if (selection?.type === "Range" && selection.anchorNode && event.currentTarget.contains(selection.anchorNode)) return;
    onSelect();
  }

  return (
    <li data-plugin-route-name={plugin.name} className={cn("plugin-manage-row", active && "is-active", globallyDisabled && "is-disabled")} onClick={openFromRow}>
      <button type="button" className="plugin-manage-row__tile-open" aria-label={`打开「${title}」配置`}
        aria-description={`${globallyDisabled ? "已禁用" : "已启用"}${loadBadge ? `，${loadBadge}` : ""}${depsMissing.length ? `，缺少 ${depsMissing.length} 个依赖` : ""}`}
        onClick={onSelect} />
      <div className="plugin-manage-row__icon">
        <PluginIcon pluginId={pluginIdValue} iconUrl={iconUrl} size="lg" loading={iconLoading} />
        {hasWarning ? <span className="plugin-manage-row__tile-warning" aria-hidden /> : null}
      </div>

      <div className="plugin-manage-row__identity">
        <div className="plugin-manage-row__name-line">
          <h4 id={titleId} title={title}>{title}</h4>
          {subtitle ? <span className="plugin-manage-row__module" title={subtitle}>{subtitle}</span> : null}
        </div>
        {showDescription ? <p className="muted" title={description}>{description}</p> : null}
        {versionLabel || sourceLabel ? (
          <div className="plugin-manage-row__compact-meta" title={[versionLabel, sourceLabel].filter(Boolean).join(" · ")}>
            {versionLabel ? <span className="plugin-manage-row__compact-version">{versionLabel}</span> : null}
            {sourceLabel ? <span className={cn("plugin-manage-row__compact-source", versionLabel && "has-version")}>{sourceLabel.replace(/插件$/, "")}</span> : null}
          </div>
        ) : null}
      </div>

      <div className="plugin-manage-row__metadata">
        {loadBadge ? <Badge variant="warn" size="compact" title={loadWhere}>{loadBadge}</Badge> : null}
        {depsMissing.length ? (
          <button type="button" disabled={repair.isPending} onClick={() => void confirmRepair()}>
            <Badge variant="warn" size="compact" title={depsMissing.join("、")}>
              {repair.isPending ? "修复中…" : `修复依赖 (${depsMissing.length})`}
            </Badge>
          </button>
        ) : null}
        {sourceLabel ? (
          <span className="plugin-manage-row__tag" title={pluginSourceDir(plugin) || sourceLabel}>
            {sourceLabel}
          </span>
        ) : null}
        {versionLabel ? <span className="plugin-manage-row__tag" title={versionLabel}>{versionLabel}</span> : null}
        {loadProcessTags.map((tag) => <span key={tag} className="plugin-manage-row__tag">{tag}</span>)}
      </div>

      <div className="plugin-manage-row__actions">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="plugin-manage-row__icon-btn plugin-manage-row__favorite"
          aria-pressed={isFavorite}
          title={isFavorite ? "取消收藏" : "收藏"}
          aria-label={isFavorite ? `取消收藏「${title}」` : `收藏「${title}」`}
          onClick={() => onToggleFavorite("favorite")}
        >
          <Star aria-hidden="true" fill={isFavorite ? "currentColor" : "none"} />
        </Button>
        <div
          className="plugin-manage-row__toggle"
          title={disableProtected ? "此插件不可禁用" : toggleDisable.isPending ? "正在更新插件状态" : "全局启用"}
          aria-busy={toggleDisable.isPending || undefined}
        >
          <Switch
            checked={!globallyDisabled}
            disabled={disableProtected || toggleDisable.isPending}
            aria-label={`全局启用「${title}」`}
            aria-describedby={disableProtected ? switchNoteId : undefined}
            onCheckedChange={(enabled) => void setPluginEnabled(enabled)}
          />
          {disableProtected ? (
            <>
              <LockKeyhole className="plugin-manage-row__toggle-lock" aria-hidden="true" />
              <span id={switchNoteId} className="sr-only">此插件不可禁用</span>
            </>
          ) : null}
        </div>
        <Button type="button" size="sm" variant="outline" className="plugin-manage-row__edit" icon={Settings2} onClick={onSelect} aria-describedby={titleId}>
          编辑
        </Button>
        <div className="plugin-manage-row__menu-slot">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="icon"
                className={cn("plugin-manage-row__icon-btn", !hasUninstall && !depsMissing.length && "plugin-manage-row__compact-only")}
                aria-label={`更多操作「${title}」`} disabled={toggleDisable.isPending}>
                <Ellipsis aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {depsMissing.length > 0 && <DropdownMenuItem disabled={repair.isPending} onSelect={() => void confirmRepair()}>
                {repair.isPending ? "修复中…" : `修复依赖 (${depsMissing.length})`}
              </DropdownMenuItem>}
              <DropdownMenuCheckboxItem checked={!globallyDisabled} disabled={disableProtected || toggleDisable.isPending}
                onCheckedChange={(enabled) => void setPluginEnabled(enabled)}>
                全局启用
              </DropdownMenuCheckboxItem>
              <DropdownMenuItem onSelect={() => onToggleFavorite("menu")}>{isFavorite ? "取消收藏" : "收藏"}</DropdownMenuItem>
              {hasUninstall ? <>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-[var(--danger,#d54848)]" onSelect={onUninstall}>{uninstallLabel}</DropdownMenuItem>
              </> : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {confirmDialog}
    </li>
  );
}
