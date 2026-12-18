import type { CommunityPluginRow, OfficialExtensionRow, PluginRow, PluginSourceKind } from "@/api/pallasTypes";
import brandAvatarUrl from "@/assets/brand-avatar.png?url";

/** 构建时带内容哈希，避免固定路径命中旧品牌图。 */
export const PALLAS_MASCOT_ICON_URL = brandAvatarUrl;

/** Only request thumbnails for same-origin plugin image routes.
 * Old Bot versions ignore the query and still serve the original image.
 * Never rewrite README URLs, external images or animated/unsupported formats.
 */
export function pluginThumbnailUrl(src: string, size: 128 | 384 = 128): string {
  const input = src.trim();
  if (!input || typeof window === "undefined") return input;
  try {
    const url = new URL(input, window.location.href);
    if (url.origin !== window.location.origin ||
      !/^\/(?:pallas)\/(?:plugin-assets|store-assets)\//.test(url.pathname) ||
      !/\.(?:png|jpe?g|webp)$/i.test(url.pathname)) return input;
    url.searchParams.set("pb_thumb", String(size));
    return input.startsWith("/") && !input.startsWith("//")
      ? `${url.pathname}${url.search}${url.hash}`
      : url.toString();
  } catch {
    return input;
  }
}


function catalogImage(url?: string | null) {
  const value = url?.trim();
  return value === "/pallas/assets/brand-avatar.png" ? PALLAS_MASCOT_ICON_URL : value;
}

/** 与 Bot `plugin_matrix.CORE_PLUGIN_NAMES` 对齐 */
const CORE_PLUGIN_IDS = new Set([
  "pb_core",
  "repeater",
  "help",
  "pb_webui",
  "request_handler",
  "blacklist",
  "drink",
  "greeting",
  "roulette",
  "take_name",
  "llm_chat",
  "pb_stats",
]);

export function isCorePluginId(pluginId: string): boolean {
  return CORE_PLUGIN_IDS.has((pluginId || "").trim());
}

export function isPallasBrandedPlugin(pluginId: string, pluginSource?: PluginSourceKind): boolean {
  if (pluginSource === "core") return true;
  return isCorePluginId(pluginId);
}

export function resolveOfficialExtensionIconUrl(
  row: Pick<OfficialExtensionRow, "package" | "icon" | "avatar" | "cover">,
): string {
  const cover = (row.cover || "").trim();
  if (cover) return cover;
  const avatar = (row.avatar || "").trim();
  if (avatar) return avatar;
  return PALLAS_MASCOT_ICON_URL;
}

export function resolveCommunityPluginIconUrl(
  row: Pick<CommunityPluginRow, "plugin_id" | "icon">,
): string {
  return (row.icon || "").trim();
}

/** 索引或资源变更后追加查询参数，避免 raw.githubusercontent.com / 浏览器长期缓存旧图 */
export function withPluginIconCacheBust(url: string, bustKey: string): string {
  const base = (url || "").trim();
  const key = (bustKey || "").trim();
  if (!base || !key) return base;
  try {
    const u = new URL(base);
    u.searchParams.set("pb_icon_v", key);
    return u.toString();
  } catch {
    const sep = base.includes("?") ? "&" : "?";
    return `${base}${sep}pb_icon_v=${encodeURIComponent(key)}`;
  }
}

export function communityPluginIconBustKey(
  row: Pick<CommunityPluginRow, "plugin_id" | "icon">,
  indexUpdatedAt?: string | null,
): string {
  const parts = [(indexUpdatedAt || "").trim(), (row.plugin_id || "").trim(), (row.icon || "").trim()].filter(
    Boolean,
  );
  return parts.join("|");
}

export function resolveCommunityPluginIconUrlWithBust(
  row: Pick<CommunityPluginRow, "plugin_id" | "icon">,
  indexUpdatedAt?: string | null,
): string {
  const raw = resolveCommunityPluginIconUrl(row);
  if (!raw) return "";
  return withPluginIconCacheBust(raw, communityPluginIconBustKey(row, indexUpdatedAt));
}

export function buildPluginIconMap(
  official: OfficialExtensionRow[],
  community: CommunityPluginRow[] | null | undefined,
  options?: { indexUpdatedAt?: string | null },
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const row of official) {
    const icon = row.icon?.trim() || row.avatar?.trim() || row.cover?.trim() || PALLAS_MASCOT_ICON_URL;
    for (const pid of row.plugin_ids || []) {
      const id = (pid || "").trim();
      if (id && icon) map[id] = icon;
    }
  }
  const indexUpdatedAt = options?.indexUpdatedAt;
  for (const row of community || []) {
    const id = (row.plugin_id || "").trim();
    const icon = resolveCommunityPluginIconUrlWithBust(row, indexUpdatedAt);
    if (id && icon) map[id] = icon;
  }
  return map;
}

export function resolvePluginIconForRow(
  row: Pick<PluginRow, "name" | "icon" | "cover" | "avatar" | "plugin_source" | "extra_package">,
  iconMap: Record<string, string>,
): string {
  const id = (row.name || "").trim();
  if (!id) return "";
  const rowIcon = catalogImage(row.icon);
  const rowAvatar = catalogImage(row.avatar);
  const cover = catalogImage(row.cover);
  const mappedIcon = catalogImage(iconMap[id]);
  // 管理列表头像只有约 40px：先用专用图标，一行只加载一张图，封面只兜底。
  const localIcon = rowIcon?.startsWith("/") && !rowIcon.startsWith("//");
  const remoteMap = mappedIcon && /^https?:\/\/|^\/\//i.test(mappedIcon);
  if (rowIcon && rowIcon !== PALLAS_MASCOT_ICON_URL && (rowIcon !== cover || (localIcon && remoteMap))) return rowIcon;
  if (mappedIcon && mappedIcon !== PALLAS_MASCOT_ICON_URL) return mappedIcon;
  if (rowAvatar) return rowAvatar;
  if (rowIcon || cover) return rowIcon || cover || "";
  if (isPallasBrandedPlugin(id, row.plugin_source)) return PALLAS_MASCOT_ICON_URL;
  return mappedIcon || "";
}

function normalizeComparableImageUrl(url: string): string {
  const raw = (url || "").trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    parsed.searchParams.delete("pb_icon_v");
    return parsed.toString();
  } catch {
    return raw.replace(/([?&])pb_icon_v=[^&]+&?/, "$1").replace(/[?&]$/, "");
  }
}

export function shouldShowPluginAvatar(iconUrl?: string | null, avatarUrl?: string | null): boolean {
  const avatar = (avatarUrl || "").trim();
  if (!avatar) return false;
  const icon = (iconUrl || "").trim();
  if (!icon) return true;
  return normalizeComparableImageUrl(icon) !== normalizeComparableImageUrl(avatar);
}
