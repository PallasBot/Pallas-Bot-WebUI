import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpToLine, Download, ExternalLink, PackageX, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import BtnIco from "@/components/BtnIco";
import NoticeDot from "@/components/NoticeDot";
import PluginIcon from "@/components/PluginIcon";
import { cn } from "@/lib/utils";
import { shortPluginVersionLabel } from "@/utils/pluginSourceLabel";
import { pluginThumbnailUrl } from "@/utils/pluginIconUrl";

export type PluginStoreMenuItem = {
  id: string;
  label: string;
  danger?: boolean;
  disabled?: boolean;
};

type Props = {
  title: string;
  subtitle?: string;
  description?: string;
  author?: string;
  pluginId: string;
  iconUrl?: string | null;
  avatarUrl?: string | null;
  installed?: boolean;
  installBusy?: boolean;
  updateBusy?: boolean;
  uninstallBusy?: boolean;
  installQueued?: boolean;
  updateQueued?: boolean;
  busy?: boolean;
  repoUrl?: string | null;
  menuItems?: PluginStoreMenuItem[];
  showInstall?: boolean;
  showUninstall?: boolean;
  showUpdate?: boolean;
  /** 已安装但无可更新内容时置灰更新按钮 */
  updateDisabled?: boolean;
  installLabel?: string;
  uninstallLabel?: string;
  updateLabel?: string;
  latestLabel?: string;
  restartPending?: boolean;
  detailLabel?: string;
  detailIcon?: LucideIcon;
  canOpen?: boolean;
  metaLinkLabel?: string;
  metaLinkUrl?: string | null;
  installedVersionLabel?: string;
  indexVersionLabel?: string;
  versionLabels?: boolean;
  progressPercent?: number | null;
  progressMessage?: string;
  /** 上新 / 可更新提醒圆点（标题旁） */
  showNotice?: boolean;
  onOpen?: () => void;
  onInstall?: () => void;
  onUninstall?: () => void;
  onUpdate?: () => void;
  onMenuAction?: (id: string) => void;
};

export default function PluginStoreCard({
  title,
  description = "",
  author = "",
  pluginId,
  iconUrl = null,
  avatarUrl = null,
  installed = false,
  installBusy = false,
  updateBusy = false,
  uninstallBusy = false,
  installQueued = false,
  updateQueued = false,
  busy = false,
  repoUrl = null,
  menuItems = [],
  showInstall = false,
  showUninstall = false,
  showUpdate = false,
  updateDisabled = false,
  installLabel = "安装",
  uninstallLabel = "卸载",
  updateLabel = "更新",
  latestLabel = "最新",
  restartPending = false,
  detailLabel = "详情",
  detailIcon = ExternalLink,
  canOpen = true,
  metaLinkLabel = "",
  metaLinkUrl = null,
  installedVersionLabel = "",
  indexVersionLabel = "",
  versionLabels = false,
  progressPercent = null,
  progressMessage = "",
  showNotice = false,
  onOpen,
  onInstall,
  onUninstall,
  onUpdate,
  onMenuAction,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [avatarImageFailed, setAvatarImageFailed] = useState(false);
  const menuRootRef = useRef<HTMLDivElement | null>(null);

  const resolvedAvatarUrl = avatarImageFailed ? null : pluginThumbnailUrl(avatarUrl || "") || null;
  const cardBusy = Boolean(
    busy || installBusy || updateBusy || uninstallBusy || installQueued || updateQueued,
  );
  const footLocked = Boolean(
    updateBusy || uninstallBusy || installBusy || busy || installQueued || updateQueued,
  );
  const showInlineProgress = Boolean(
    (installBusy || updateBusy || uninstallBusy || busy)
      && ((progressMessage || "").trim() || progressPercent != null),
  );
  const clampedProgress =
    progressPercent == null ? null : Math.max(0, Math.min(100, Math.round(Number(progressPercent) || 0)));
  const hasMenu = menuItems.some((item) => !item.disabled);
  const hasMetaLink = Boolean((metaLinkLabel || "").trim() && (metaLinkUrl || "").trim());
  const versionChips = useMemo(() => {
    const chips: Array<{ key: string; value: string; label: string }> = [];
    const installedVer = (installedVersionLabel || "").trim();
    const indexVer = (indexVersionLabel || "").trim();
    if (installedVer) chips.push({ key: "installed", value: installedVer, label: versionLabels ? "已安装：" : "" });
    if (indexVer) chips.push({ key: "index", value: indexVer, label: "索引：" });
    return chips;
  }, [installedVersionLabel, indexVersionLabel, versionLabels]);

  useEffect(() => {
    setAvatarImageFailed(false);
  }, [iconUrl, avatarUrl]);

  useEffect(() => {
    if (!menuOpen) return;
    function onDocumentClick(event: MouseEvent) {
      const root = menuRootRef.current;
      if (root && !root.contains(event.target as Node)) setMenuOpen(false);
    }
    document.addEventListener("click", onDocumentClick);
    return () => document.removeEventListener("click", onDocumentClick);
  }, [menuOpen]);

  function onCardClick() {
    if (!canOpen) return;
    onOpen?.();
  }

  function onMenuItem(item: PluginStoreMenuItem) {
    if (item.disabled) return;
    setMenuOpen(false);
    onMenuAction?.(item.id);
  }

  return (
    <article
      className={cn(
        "plugin-store-card ui-card ui-card--glass",
        installed && "plugin-store-card--installed",
        cardBusy && "plugin-store-card--busy",
        canOpen && "plugin-store-card--clickable ui-card--interactive",
      )}
      onClick={onCardClick}
    >
      {hasMenu ? (
        <div ref={menuRootRef} className="plugin-store-card__menu-corner">
          <button
            type="button"
            className="btn ui-btn ui-btn--ghost ui-btn--sm plugin-store-card__menu-trigger"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-label="更多操作"
            disabled={footLocked}
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((v) => !v);
            }}
          >
            ⋯
          </button>
          {menuOpen ? (
            <div className="plugin-store-card__menu" role="menu">
              {menuItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  className={cn(
                    "plugin-store-card__menu-item",
                    item.danger && "plugin-store-card__menu-item--danger",
                  )}
                  disabled={item.disabled}
                  onClick={(e) => {
                    e.stopPropagation();
                    onMenuItem(item);
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="ui-card__content">
        <div className="plugin-store-card__layout">
          <div className="plugin-store-card__media">
            <div className="plugin-store-card__cover">
              <PluginIcon pluginId={pluginId} iconUrl={iconUrl} size="xl" loading="lazy" verifyLocalPng />
            </div>
            {resolvedAvatarUrl ? (
              <div className="plugin-store-card__avatar">
                <img
                  src={resolvedAvatarUrl}
                  alt={author || title}
                  loading="lazy"
                  onError={() => setAvatarImageFailed(true)}
                />
              </div>
            ) : null}
          </div>

          <div className="plugin-store-card__info">
            <h3 className="plugin-store-card__title" title={title}>
              <span className="plugin-store-card__title-text">{title}</span>
              {showNotice ? <NoticeDot className="plugin-store-card__notice-dot" /> : null}
            </h3>
            {author ? (
              <p className="plugin-store-card__byline muted" title={author}>
                {author}
              </p>
            ) : null}
            {hasMetaLink || versionChips.length ? (
              <div className={cn("plugin-store-card__meta-row", versionLabels && "plugin-store-card__meta-row--versions")}>
                {hasMetaLink ? (
                  <a
                    className="plugin-store-card__meta-link"
                    href={metaLinkUrl || undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {metaLinkLabel}
                  </a>
                ) : null}
                {versionChips.map((chip) => (
                  <span
                    key={chip.key}
                    className="plugin-store-card__version-text"
                    title={chip.value}
                  >
                    {chip.label}{versionLabels && (chip.value === "未知" || chip.value.startsWith("提交 "))
                      ? chip.value
                      : shortPluginVersionLabel(chip.value)}
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          {showInlineProgress ? (
            <div className="plugin-store-card__summary plugin-store-card__summary--progress">
              <p className="plugin-store-card__progress-msg muted" title={progressMessage || undefined}>
                {(progressMessage || "").trim() || "处理中…"}
              </p>
              <div className="plugin-store-card__progress-row">
                <div className="plugin-store-card__progress-track" aria-hidden="true">
                  <div
                    className="plugin-store-card__progress-fill"
                    style={{ width: `${clampedProgress ?? 8}%` }}
                  />
                </div>
                {clampedProgress != null ? (
                  <span className="plugin-store-card__progress-pct muted">{clampedProgress}%</span>
                ) : null}
              </div>
            </div>
          ) : description ? (
            <div className="plugin-store-card__summary">
              <p className="plugin-store-card__desc muted" title={description}>
                {description}
              </p>
            </div>
          ) : null}
        </div>
      </div>

      <div className="ui-card__footer">
        <div className="plugin-store-card__foot" onClick={(e) => e.stopPropagation()}>
          <div className="plugin-store-card__foot-main console-control-row console-control-row--compact">
            {showUninstall || showUpdate ? (
              <>
                {showUpdate && (!updateDisabled || updateBusy || updateQueued) ? (
                  <button
                    type="button"
                    className="group btn ui-btn ui-btn--primary btn--primary plugin-store-card__foot-btn"
                    disabled={footLocked}
                    onClick={onUpdate}
                  >
                    <BtnIco
                      icon={ArrowUpToLine}
                      motion="up"
                      busy={updateBusy}
                      className="plugin-store-card__foot-ico"
                    />
                    <span>
                      {updateBusy ? "更新中…" : updateQueued ? "排队中" : updateLabel}
                    </span>
                  </button>
                ) : showUpdate ? (
                  <div className="plugin-store-card__update-status">
                    {restartPending ? <Badge variant="warn" size="compact">待重启</Badge> : latestLabel}
                  </div>
                ) : null}
                {showUninstall ? (
                  <button
                    type="button"
                    className="group btn ui-btn ui-btn--destructive btn--danger plugin-store-card__foot-btn"
                    disabled={footLocked}
                    onClick={() => onUninstall?.()}
                  >
                    <BtnIco
                      icon={PackageX}
                      motion="scale"
                      busy={uninstallBusy}
                      className="plugin-store-card__foot-ico"
                    />
                    <span>{uninstallBusy ? "卸载中…" : uninstallLabel}</span>
                  </button>
                ) : null}
              </>
            ) : showInstall ? (
              <>
                <button
                  type="button"
                  className="group btn ui-btn ui-btn--primary btn--primary plugin-store-card__foot-btn"
                  disabled={footLocked || installQueued}
                  onClick={() => !installQueued && onInstall?.()}
                >
                  <BtnIco
                    icon={Download}
                    motion="down"
                    busy={installBusy || busy}
                    className="plugin-store-card__foot-ico"
                  />
                  <span>{installBusy || busy ? "安装中…" : installQueued ? "排队中" : installLabel}</span>
                </button>
                {hasMetaLink && repoUrl === metaLinkUrl ? null : repoUrl ? (
                  <a
                    className="btn ui-btn ui-btn--default plugin-store-card__foot-btn plugin-store-card__secondary-with-install"
                    href={repoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <BtnIco icon={detailIcon} className="plugin-store-card__foot-ico" />
                    {detailLabel}
                  </a>
                ) : canOpen ? (
                  <button
                    type="button"
                    className="btn ui-btn ui-btn--default plugin-store-card__foot-btn plugin-store-card__secondary-with-install"
                    onClick={() => onOpen?.()}
                  >
                    <BtnIco icon={detailIcon} className="plugin-store-card__foot-ico" />
                    {detailLabel}
                  </button>
                ) : null}
              </>
            ) : canOpen ? (
              <button
                type="button"
                className="btn ui-btn ui-btn--default plugin-store-card__foot-btn plugin-store-card__foot-btn--full"
                onClick={() => onOpen?.()}
              >
                <BtnIco icon={detailIcon} className="plugin-store-card__foot-ico" />
                {detailLabel}
              </button>
            ) : repoUrl ? (
              <a
                className="btn ui-btn ui-btn--default plugin-store-card__foot-btn plugin-store-card__foot-btn--full"
                href={repoUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <BtnIco icon={detailIcon} className="plugin-store-card__foot-ico" />
                {detailLabel}
              </a>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  );
}
