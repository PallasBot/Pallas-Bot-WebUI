import { http } from "@/api/http";
import type { components } from "./generated/pallasConsoleOpenapi";
import { PREFS_DEFAULTS, type PrefsSlice } from "@/theme/applyShellTheme";
import { DEFAULT_CUSTOM_ACCENT, normalizeCustomAccent } from "@/theme/customAccent";
import { DEFAULT_FONT_MODE, normalizeFontFamily, normalizeFontMode } from "@/theme/fontPreferences";
import { WALLPAPER_DEFAULTS, type WallpaperStyle } from "@/theme/wallpaperPrefs";

export type WallpaperImageInfo = { revision: string; mime: string; size: number };
export type UiPreferences = {
  initialized: boolean;
  revision: string | null;
  prefs: PrefsSlice;
  customAccentSupported?: boolean;
  fontPreferencesSupported?: boolean;
  wallpaper: WallpaperStyle & { image: WallpaperImageInfo | null };
};
export type UiPreferencesPatch = { prefs?: Partial<PrefsSlice>; wallpaper?: Partial<WallpaperStyle> };
type Envelope = { ok: true; data: UiPreferences };
function unpack(data: Envelope): UiPreferences {
  const validFields = (obj: unknown, defaults: Record<string, unknown>): boolean =>
    !!obj && typeof obj === "object" && Object.entries(defaults).every(([key, value]) => {
      if (key === "image" || key === "customAccent" || key === "fontMode" || key === "customFontFamily") return true;
      const field = (obj as Record<string, unknown>)[key];
      return typeof field === typeof value && (typeof value !== "number" || Number.isFinite(field));
    });
  const row = data?.data;
  if (data?.ok !== true || typeof row?.initialized !== "boolean" ||
    (row.revision !== null && typeof row.revision !== "string") ||
    (row.initialized && !row.revision) ||
    !validFields(row.prefs, PREFS_DEFAULTS) || !validFields(row.wallpaper, WALLPAPER_DEFAULTS) ||
    (row.wallpaper.image !== null && (!row.wallpaper.image?.revision ||
      !["image/png", "image/jpeg", "image/webp"].includes(row.wallpaper.image.mime) ||
      !Number.isFinite(row.wallpaper.image.size) || row.wallpaper.image.size <= 0))) {
    throw new Error("Bot 偏好响应无效");
  }
  const customAccentSupported = Object.prototype.hasOwnProperty.call(row.prefs, "customAccent");
  const customAccent = normalizeCustomAccent(row.prefs.customAccent);
  if (customAccentSupported && !customAccent) throw new Error("Bot 自定义强调色无效");
  const fontPreferencesSupported = Object.prototype.hasOwnProperty.call(row.prefs, "fontMode") &&
    Object.prototype.hasOwnProperty.call(row.prefs, "customFontFamily");
  const fontMode = normalizeFontMode(row.prefs.fontMode);
  const customFontFamily = normalizeFontFamily(row.prefs.customFontFamily);
  if (fontPreferencesSupported && (row.prefs.fontMode !== fontMode || customFontFamily === null ||
    (fontMode === "custom" && !customFontFamily))) throw new Error("Bot 字体偏好无效");
  return {
    ...row, customAccentSupported, fontPreferencesSupported,
    prefs: { ...row.prefs, customAccent: customAccent ?? DEFAULT_CUSTOM_ACCENT,
      fontMode: fontPreferencesSupported ? fontMode : DEFAULT_FONT_MODE,
      customFontFamily: fontPreferencesSupported ? customFontFamily! : "" },
  };
}

type FontInstallState = components["schemas"]["FontInstallState"];

/** Older Bot versions install the original full archive. */
export function miSansDownloadSize(bytes?: number | null) {
  return `约 ${typeof bytes === "number" && Number.isFinite(bytes) && bytes > 0 ? Math.round(bytes / 1_000_000) : 228} MB`;
}

export async function fetchMiSansStatus({ signal }: { signal: AbortSignal }) {
  return (await http.get<FontInstallState>("/preferences/misans", { signal })).data;
}

export async function installMiSans() {
  return (await http.post<FontInstallState>("/preferences/misans", { accepted: true })).data;
}

export async function fetchUiPreferences(signal?: AbortSignal): Promise<UiPreferences> {
  const { data } = await http.get<Envelope>("/preferences/ui", { signal });
  return unpack(data);
}
export async function patchUiPreferences(revision: string | null, patch: UiPreferencesPatch, signal?: AbortSignal): Promise<UiPreferences> {
  const { data } = await http.patch<Envelope>("/preferences/ui", { revision, ...patch }, { signal });
  return unpack(data);
}
export async function uploadUiWallpaper(revision: string | null, file: File, signal?: AbortSignal): Promise<UiPreferences> {
  const form = new FormData();
  form.append("revision", revision ?? "");
  form.append("file", file);
  const { data } = await http.post<Envelope>("/preferences/wallpaper", form, { signal, timeout: 60_000 });
  return unpack(data);
}
export async function deleteUiWallpaper(revision: string | null, signal?: AbortSignal): Promise<UiPreferences> {
  const { data } = await http.delete<Envelope>("/preferences/wallpaper", { data: { revision }, signal });
  return unpack(data);
}
export async function fetchUiWallpaperImage(revision: string, signal?: AbortSignal): Promise<Blob> {
  const { data } = await http.get<Blob>("/preferences/wallpaper/image", {
    params: { revision }, responseType: "blob", signal, timeout: 60_000,
  });
  if (!["image/png", "image/jpeg", "image/webp"].includes(data.type) || !data.size || data.size > 20 * 1024 * 1024) {
    throw new Error("Bot 返回无效背景图片");
  }
  return data;
}
