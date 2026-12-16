import { useEffect, useId, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Ban, Ellipsis, Settings2, Star } from "lucide-react";
import { axiosErrorDetail } from "@/api/http";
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
  pluginSourceBadgeVariant,
  pluginSourceDir,
  pluginSourceLabel,
  pluginVersionLabel,
} from "@/utils/pluginSourceLabel";
import PluginIcon from "@/components/PluginIcon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import { pushConsoleToast } from "@/utils/consoleToast";
import { cn } from "@/lib/utils";
import { invalidatePluginCatalogQueries } from "@/utils/catalogQueryInvalidation";

type Props = {
  plugin: PluginRow;
  iconUrl?: string | null;
  avatarUrl?: string | null;
  active?: boolean;
  isFavorite: boolean;
  onToggleFavorite: () => void;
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
  avatarUrl,
  active,
  isFavorite,
  onToggleFavorite,
  globalDisableRevision,
  onSelect,
  onUninstall,
}: Props) {
  const titleId = useId();
  const qc = useQueryClient();
  const { confirm, confirmDialog } = useConsoleConfirm();
  const [avatarImageFailed, setAvatarImageFailed] = useState(false);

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
  const disableProtected = Boolean(plugin.global_disable_protected);
  const uninstallLabel = plugin.uninstall_kind === "dir" || plugin.uninstall_kind === "community" ? "删除" : "卸载";

  const resolvedAvatarUrl =
    !avatarImageFailed && (avatarUrl || "").trim() ? (avatarUrl || "").trim() : null;

  useEffect(() => {
    setAvatarImageFailed(false);
  }, [iconUrl, avatarUrl]);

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

  async function toggleGlobalDisable() {
    const next = !globallyDisabled;
    if (disableProtected || toggleDisable.isPending) return;
    if (next) {
      const ok = await confirm({
        title: "禁用此插件",
        subtitle: `确定全局禁用「${title}」？`,
        warnings: ["所有实例、所有群都不会再运行此插件；白名单群除外。"],
        confirmLabel: "禁用",
      });
      if (!ok) return;
    }
    toggleDisable.mutate(next);
  }

  return (
    <li className={cn("plugin-manage-row", active && "is-active")}>
      <div className="plugin-manage-row__icon">
        <PluginIcon pluginId={pluginIdValue} iconUrl={iconUrl} size="lg" />
        {resolvedAvatarUrl ? (
          <img
            src={resolvedAvatarUrl}
            alt=""
            loading="lazy"
            onError={() => setAvatarImageFailed(true)}
          />
        ) : null}
      </div>

      <div className="plugin-manage-row__identity">
        <div className="plugin-manage-row__name-line">
          <h3 id={titleId} title={title}>{title}</h3>
          {subtitle ? <span className="plugin-manage-row__module" title={subtitle}>{subtitle}</span> : null}
        </div>
        {showDescription ? <p className="muted" title={description}>{description}</p> : null}
      </div>

      <div className="plugin-manage-row__metadata">
        {globallyDisabled ? <Badge variant="neutral" size="compact">已禁用</Badge> : null}
        {loadBadge ? <Badge variant="warn" size="compact" title={loadWhere}>{loadBadge}</Badge> : null}
        {depsMissing.length ? (
          <Badge
            variant="warn"
            size="compact"
            title={`缺少依赖：${depsMissing.join("、")}。请在 Bot 环境执行 uv pip install 补装。`}
          >
            缺依赖 {depsMissing.length}
          </Badge>
        ) : null}
        {sourceLabel ? (
          <Badge
            variant={pluginSourceBadgeVariant(plugin.plugin_source)}
            size="compact"
            title={pluginSourceDir(plugin) || sourceLabel}
          >
            {sourceLabel}
          </Badge>
        ) : null}
        {versionLabel ? <span className="plugin-manage-row__tag" title={versionLabel}>{versionLabel}</span> : null}
        {loadProcessTags.map((tag) => <span key={tag} className="plugin-manage-row__tag">{tag}进程</span>)}
      </div>

      <div className="plugin-manage-row__actions">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="plugin-manage-row__icon-btn"
          aria-pressed={isFavorite}
          title={isFavorite ? "取消收藏" : "收藏"}
          aria-label={isFavorite ? `取消收藏「${title}」` : `收藏「${title}」`}
          onClick={onToggleFavorite}
        >
          <Star aria-hidden="true" fill={isFavorite ? "currentColor" : "none"} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="plugin-manage-row__toggle"
          icon={Ban}
          iconBusy={toggleDisable.isPending}
          disabled={disableProtected || toggleDisable.isPending}
          onClick={() => void toggleGlobalDisable()}
        >
          {toggleDisable.isPending ? "处理中…" : disableProtected ? "不可禁用" : globallyDisabled ? "启用" : "禁用"}
        </Button>
        <Button type="button" size="sm" variant="outline" icon={Settings2} onClick={onSelect} aria-describedby={titleId}>
          编辑
        </Button>
        <div className="plugin-manage-row__menu-slot">
          {plugin.uninstallable && onUninstall ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="icon" className="plugin-manage-row__icon-btn" aria-label={`更多操作「${title}」`} disabled={toggleDisable.isPending}>
                  <Ellipsis aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem className="text-[var(--danger,#d54848)]" onSelect={onUninstall}>{uninstallLabel}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      </div>
      {confirmDialog}
    </li>
  );
}
