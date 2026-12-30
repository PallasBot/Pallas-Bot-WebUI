/**
 * 读写 Vue 同款 localStorage，同步 html dataset 与圆角 CSS 变量。
 */

import { DEFAULT_CUSTOM_ACCENT, customAccentColors, normalizeCustomAccent } from "./customAccent";
import { applyFontPreference, DEFAULT_FONT_MODE, normalizeFontFamily, normalizeFontMode, type FontMode } from "./fontPreferences";
import { readLiquidRefraction, supportsBackdropSvgRefraction, syncLiquidRefractionFilter } from "./liquidRefraction";

const STORAGE_KEY = "pallas_console_prefs_v1";
const SIDEBAR_PREF_EVENT = "pallas:sidebar-preference";
const PREF_EVENT = "pallas:ui-preference";
const MOBILE_DOCK_KEY = "pallas_mobile_dock_style_v1";
const MOBILE_DOCK_EVENT = "pallas:mobile-dock-preference";

export type ThemeMode = "dark" | "light" | "system";
export type RadiusMode = "tight" | "default" | "round";
export type SurfaceStyle = "solid" | "glass" | "liquid";
export type MobileDockStyle = "liquid" | "flat";
export type SidebarLayout = "docked" | "floating" | "line";
export type SidebarWidth = "compact" | "default" | "wide";
export type WorkspaceSwitchMode = "tabs" | "dropdown" | "bottom";
export type MotionPreference = "standard" | "gentle" | "off";
export type DensityMode = "comfortable" | "compact";
export type UiPreset = "gs" | "shadcn";
export type AccentPreset = "sky" | "indigo" | "emerald" | "rose" | "amber" | "violet" | "custom";

export type PrefsSlice = {
  theme: ThemeMode;
  controlRadius: number;
  radius: RadiusMode;
  surfaceStyle: SurfaceStyle;
  density: DensityMode;
  motionPreference: MotionPreference;
  accentPreset: AccentPreset;
  customAccent: string;
  fontMode: FontMode;
  customFontFamily: string;
  uiPreset: UiPreset;
  sidebarCollapsed: boolean;
  sidebarLayout: SidebarLayout;
  sidebarWidth: SidebarWidth;
  workspaceSwitchMode: WorkspaceSwitchMode;
  glassBlur: number;
  cardGlassOpacity: number;
  /** 卡片/壳层阴影强度倍率（0–2.5，默认 0.55） */
  shadowIntensity: number;
  /** 应用 WebUI/Bot 更新后是否自动弹出 CHANGELOG（默认开） */
  showUpdateChangelog: boolean;
  tablePageSize: number;
  botGitHistoryLimit: number;
};

const DEFAULTS: PrefsSlice = {
  theme: "system",
  controlRadius: 10,
  radius: "default",
  surfaceStyle: "glass",
  density: "comfortable",
  motionPreference: "standard",
  accentPreset: "violet",
  customAccent: DEFAULT_CUSTOM_ACCENT,
  fontMode: DEFAULT_FONT_MODE,
  customFontFamily: "",
  uiPreset: "shadcn",
  sidebarCollapsed: false,
  sidebarLayout: "docked",
  sidebarWidth: "default",
  workspaceSwitchMode: "dropdown",
  glassBlur: 12,
  cardGlassOpacity: 0.25,
  /** 默认阴影强度 55% */
  shadowIntensity: 0.55,
  showUpdateChangelog: true,
  tablePageSize: 12,
  botGitHistoryLimit: 10,
};

/** 偏好默认值（复原滑块等用） */
export const PREFS_DEFAULTS: Readonly<PrefsSlice> = DEFAULTS;

/** 分段「紧凑 / 默认 / 更圆」对应的控件圆角 px，与 DEFAULTS.controlRadius 对齐 */
export const RADIUS_PRESET_PX: Record<RadiusMode, number> = {
  tight: 6,
  default: 10,
  round: 16,
};

const ACCENTS = new Set<AccentPreset>(["sky", "indigo", "emerald", "rose", "amber", "violet", "custom"]);

/** shadcn HSL 分量（无 hsl() 包裹），与 tokens.css 各 data-accent 对齐。 */
const ACCENT_HSL: Record<Exclude<AccentPreset, "custom">, { dark: string; light: string; fgDark: string; fgLight: string }> = {
  sky: { dark: "199 89% 60%", light: "199 89% 40%", fgDark: "210 40% 98%", fgLight: "0 0% 100%" },
  indigo: { dark: "239 84% 74%", light: "239 84% 60%", fgDark: "240 10% 8%", fgLight: "0 0% 100%" },
  emerald: { dark: "160 84% 52%", light: "160 84% 32%", fgDark: "160 20% 8%", fgLight: "0 0% 100%" },
  rose: { dark: "350 89% 72%", light: "347 77% 50%", fgDark: "0 0% 100%", fgLight: "0 0% 100%" },
  amber: { dark: "43 96% 56%", light: "32 95% 44%", fgDark: "30 20% 10%", fgLight: "0 0% 100%" },
  violet: { dark: "258 90% 76%", light: "263 70% 58%", fgDark: "260 20% 10%", fgLight: "0 0% 100%" },
};

function clampControlRadius(px: number): number {
  return Math.min(24, Math.max(0, Math.round(Number.isFinite(px) ? px : DEFAULTS.controlRadius)));
}

function clampShadowIntensity(v: number): number {
  const n = Number.isFinite(v) ? v : DEFAULTS.shadowIntensity;
  return Math.min(2.5, Math.max(0, Math.round(n * 100) / 100));
}

function radiusModeFromControlPx(px: number): RadiusMode {
  if (px <= 8) return "tight";
  if (px >= 16) return "round";
  return "default";
}

export function readLocalPrefs(): PrefsSlice {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<PrefsSlice>;
    const controlRadius = clampControlRadius(
      parsed.controlRadius != null ? Number(parsed.controlRadius) : DEFAULTS.controlRadius,
    );
    const accent = ACCENTS.has(parsed.accentPreset as AccentPreset)
      ? (parsed.accentPreset as AccentPreset)
      : DEFAULTS.accentPreset;
    return {
      ...DEFAULTS,
      ...Object.fromEntries(Object.keys(DEFAULTS).filter((key) => key in parsed).map((key) => [key, parsed[key as keyof PrefsSlice]])),
      theme: parsed.theme === "dark" || parsed.theme === "light" ? parsed.theme : DEFAULTS.theme,
      controlRadius,
      radius:
        parsed.radius === "tight" || parsed.radius === "default" || parsed.radius === "round"
          ? parsed.radius
          : radiusModeFromControlPx(controlRadius),
      surfaceStyle:
        parsed.surfaceStyle === "solid" || parsed.surfaceStyle === "glass" || parsed.surfaceStyle === "liquid"
          ? parsed.surfaceStyle
          : DEFAULTS.surfaceStyle,
      density: parsed.density === "compact" || parsed.density === "comfortable" ? parsed.density : DEFAULTS.density,
      motionPreference: parsed.motionPreference === "off" || parsed.motionPreference === "gentle" ? parsed.motionPreference : DEFAULTS.motionPreference,
      accentPreset: accent,
      customAccent: normalizeCustomAccent(parsed.customAccent) ?? DEFAULT_CUSTOM_ACCENT,
      fontMode: normalizeFontMode(parsed.fontMode),
      customFontFamily: normalizeFontFamily(parsed.customFontFamily) ?? "",
      uiPreset: parsed.uiPreset === "gs" || parsed.uiPreset === "shadcn" ? parsed.uiPreset : DEFAULTS.uiPreset,
      sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
      sidebarLayout: parsed.sidebarLayout === "floating" || parsed.sidebarLayout === "line" ? parsed.sidebarLayout : DEFAULTS.sidebarLayout,
      sidebarWidth: parsed.sidebarWidth === "compact" || parsed.sidebarWidth === "wide" ? parsed.sidebarWidth : DEFAULTS.sidebarWidth,
      workspaceSwitchMode: parsed.workspaceSwitchMode === "tabs" || parsed.workspaceSwitchMode === "dropdown" || parsed.workspaceSwitchMode === "bottom" ? parsed.workspaceSwitchMode : DEFAULTS.workspaceSwitchMode,
      glassBlur: Number.isFinite(Number(parsed.glassBlur)) ? Math.min(60, Math.max(0, Math.round(Number(parsed.glassBlur)))) : DEFAULTS.glassBlur,
      cardGlassOpacity: Number.isFinite(Number(parsed.cardGlassOpacity))
        ? Math.min(1, Math.max(0, Number(parsed.cardGlassOpacity)))
        : DEFAULTS.cardGlassOpacity,
      shadowIntensity: clampShadowIntensity(
        Number.isFinite(Number(parsed.shadowIntensity))
          ? Number(parsed.shadowIntensity)
          : DEFAULTS.shadowIntensity,
      ),
      tablePageSize: Math.min(80, Math.max(4, Math.floor(Number(parsed.tablePageSize)) || 12)),
      botGitHistoryLimit: Math.min(50, Math.max(5, Math.floor(Number(parsed.botGitHistoryLimit)) || 10)),
      showUpdateChangelog:
        parsed.showUpdateChangelog === undefined
          ? DEFAULTS.showUpdateChangelog
          : Boolean(parsed.showUpdateChangelog),
    };
  } catch {
    return { ...DEFAULTS };
  }
}

let managedPrefs: PrefsSlice | null = null;
let syncWriter: ((patch: Partial<PrefsSlice>) => void) | null = null;

export function readPrefs(): PrefsSlice {
  return managedPrefs ?? readLocalPrefs();
}

function writeCache(next: PrefsSlice) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const prev = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...prev, ...next }));
  } catch { /* Console can still use confirmed server preferences in memory. */ }
}

function notifyPrefs(cur: PrefsSlice) {
  applyShellTheme();
  const saved = readPrefs();
  if (Object.keys(DEFAULTS).some((key) => cur[key as keyof PrefsSlice] !== saved[key as keyof PrefsSlice])) {
    window.dispatchEvent(new Event(PREF_EVENT));
  }
  if (cur.sidebarCollapsed !== saved.sidebarCollapsed || cur.sidebarLayout !== saved.sidebarLayout ||
    cur.sidebarWidth !== saved.sidebarWidth || cur.workspaceSwitchMode !== saved.workspaceSwitchMode) {
    window.dispatchEvent(new Event(SIDEBAR_PREF_EVENT));
  }
}

/** Device-local navigation choice; never overwrite the shared surface preference. */
export function readMobileDockStyle(): MobileDockStyle {
  try {
    return localStorage.getItem(MOBILE_DOCK_KEY) === "flat" ? "flat" : "liquid";
  } catch {
    return "liquid";
  }
}

export function writeMobileDockStyle(style: MobileDockStyle): boolean {
  try {
    if (style === "flat") localStorage.setItem(MOBILE_DOCK_KEY, style);
    else localStorage.removeItem(MOBILE_DOCK_KEY);
  } catch {
    return false;
  }
  applyShellTheme();
  window.dispatchEvent(new Event(MOBILE_DOCK_EVENT));
  return readMobileDockStyle() === style;
}

export function subscribeMobileDockStyle(onChange: () => void): () => void {
  const storage = (event: StorageEvent) => {
    if (event.key === MOBILE_DOCK_KEY || event.key === null) onChange();
  };
  window.addEventListener(MOBILE_DOCK_EVENT, onChange);
  window.addEventListener("storage", storage);
  return () => {
    window.removeEventListener(MOBILE_DOCK_EVENT, onChange);
    window.removeEventListener("storage", storage);
  };
}

export function subscribePrefs(onChange: () => void): () => void {
  window.addEventListener(PREF_EVENT, onChange);
  return () => window.removeEventListener(PREF_EVENT, onChange);
}

export function setPrefsSyncWriter(writer: ((patch: Partial<PrefsSlice>) => void) | null) {
  const cur = readPrefs();
  syncWriter = writer;
  managedPrefs = writer ? cur : null;
  notifyPrefs(cur);
}

export function applyManagedPrefs(next: PrefsSlice, persist: boolean) {
  const cur = readPrefs();
  if (persist) writeCache(next);
  if (syncWriter) managedPrefs = next;
  notifyPrefs(cur);
}

export function writePrefs(patch: Partial<PrefsSlice>): PrefsSlice {
  const cur = readPrefs();
  if (patch.customAccent !== undefined) {
    const normalized = normalizeCustomAccent(patch.customAccent);
    if (!normalized) return cur;
    patch = { ...patch, customAccent: normalized };
  }
  if (patch.glassBlur !== undefined) patch = { ...patch, glassBlur: Number.isFinite(patch.glassBlur) ? Math.min(60, Math.max(0, Math.round(patch.glassBlur))) : DEFAULTS.glassBlur };
  if (patch.cardGlassOpacity !== undefined) patch = { ...patch, cardGlassOpacity: Number.isFinite(patch.cardGlassOpacity) ? Math.min(1, Math.max(0, patch.cardGlassOpacity)) : DEFAULTS.cardGlassOpacity };
  if (patch.shadowIntensity !== undefined) patch = { ...patch, shadowIntensity: clampShadowIntensity(patch.shadowIntensity) };
  if (patch.customFontFamily !== undefined) {
    const family = normalizeFontFamily(patch.customFontFamily);
    if (family === null) return cur;
    patch = { ...patch, customFontFamily: family };
  }
  const next = { ...cur, ...patch };
  if (next.fontMode === "custom" && !next.customFontFamily) return cur;
  if (patch.controlRadius !== undefined && patch.radius === undefined) {
    next.controlRadius = clampControlRadius(patch.controlRadius);
    next.radius = radiusModeFromControlPx(next.controlRadius);
  } else if (patch.radius !== undefined && patch.controlRadius === undefined) {
    next.radius = patch.radius;
    next.controlRadius = RADIUS_PRESET_PX[patch.radius];
  } else if (patch.controlRadius !== undefined) {
    next.controlRadius = clampControlRadius(patch.controlRadius);
  }
  if (syncWriter) {
    const explicit = { ...patch };
    if (patch.radius !== undefined || patch.controlRadius !== undefined) {
      explicit.radius = next.radius;
      explicit.controlRadius = next.controlRadius;
    }
    managedPrefs = next;
    syncWriter(explicit);
  } else {
    writeCache(next);
  }
  notifyPrefs(cur);
  return next;
}

function systemPrefersDark(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function resolveTheme(theme: ThemeMode): "dark" | "light" {
  if (theme === "system") return systemPrefersDark() ? "dark" : "light";
  return theme;
}

export function readSidebarCollapsed(): boolean {
  return Boolean(readPrefs().sidebarCollapsed);
}

export function writeSidebarCollapsed(collapsed: boolean): void {
  writePrefs({ sidebarCollapsed: collapsed });
}

export function subscribeSidebarCollapsed(onChange: () => void): () => void {
  window.addEventListener(SIDEBAR_PREF_EVENT, onChange);
  return () => window.removeEventListener(SIDEBAR_PREF_EVENT, onChange);
}

function applyRadiusCssVars(el: HTMLElement, controlPx: number): void {
  const r = clampControlRadius(controlPx);
  const sm = Math.max(0, r - 2);
  /* 圆角基准约 10px（DEFAULTS.controlRadius） */
  const md = r;
  const lg = r === 0 ? 0 : r + 2;
  const shell = r;
  el.style.setProperty("--radius-control", `${r}px`);
  el.style.setProperty("--radius-sm", `${sm}px`);
  el.style.setProperty("--radius-md", `${md}px`);
  el.style.setProperty("--radius-lg", `${lg}px`);
  el.style.setProperty("--radius-shell", `${shell}px`);
  el.style.setProperty("--radius-textarea", `${sm}px`);
  el.style.setProperty("--radius", `${r}px`);
  el.style.setProperty("--radius-3xl", `${Math.min(32, r * 2.4)}px`);
}

/** 黑白预设：Tailwind `text-primary` / Switch 等走 --ui-*，须跟前景中性灰，勿留彩色 accent。 */
const MONO_PRIMARY_HSL = {
  dark: { primary: "240 5% 96%", primaryFg: "240 5% 8%" },
  light: { primary: "240 6% 10%", primaryFg: "0 0% 100%" },
} as const;

/** 把 hub accent / 黑白预设同步到 shadcn --ui-primary / --ui-ring（HSL 分量）。
 * 勿写 hub 的 --accent / --primary / --ring：那些是完整色值，供 color-mix 使用。
 */
function applyShadcnAccentVars(
  el: HTMLElement,
  accent: AccentPreset,
  customAccent: string,
  theme: "dark" | "light",
  uiPreset: UiPreset,
): void {
  const mono = MONO_PRIMARY_HSL[theme];
  const custom = accent === "custom" ? customAccentColors(customAccent, theme) : null;
  const row = accent === "custom" ? ACCENT_HSL.violet : ACCENT_HSL[accent] ?? ACCENT_HSL.violet;
  const color = custom?.hsl ?? (theme === "dark" ? row.dark : row.light);
  const fg = custom?.fgHsl ?? (theme === "dark" ? row.fgDark : row.fgLight);
  if (custom) el.style.setProperty("--custom-accent", custom.color);
  else el.style.removeProperty("--custom-accent");
  const primary = uiPreset === "shadcn" ? mono.primary : color;
  const primaryFg = uiPreset === "shadcn" ? mono.primaryFg : fg;
  // 清掉旧版误写的 HSL 分量，避免盖住 hub 完整色值
  el.style.removeProperty("--primary");
  el.style.removeProperty("--primary-foreground");
  el.style.removeProperty("--ring");
  el.style.removeProperty("--sidebar-primary");
  el.style.removeProperty("--sidebar-primary-foreground");
  el.style.removeProperty("--sidebar-ring");
  el.style.setProperty("--ui-primary", primary);
  el.style.setProperty("--ui-primary-foreground", primaryFg);
  el.style.setProperty("--ui-ring", primary);
  el.style.setProperty("--ui-sidebar-primary", primary);
  el.style.setProperty("--ui-sidebar-primary-foreground", primaryFg);
  el.style.setProperty("--ui-sidebar-ring", primary);
  // 插件卡片按钮用的「真强调色」：shadcn 预设会把 --accent 覆写成前景色，这里单独导出强调色与其可读前景
  el.style.setProperty("--accent-hue", `hsl(${color})`);
  el.style.setProperty("--accent-fg", `hsl(${fg})`);
}

export function applyShellTheme(): void {
  const prefs = readPrefs();
  const theme = resolveTheme(prefs.theme);
  const el = document.documentElement;
  el.dataset.theme = theme;
  el.dataset.radius = prefs.radius;
  // 兼容旧版 liquid 偏好：普通页面使用纯色表面，小型交互控件使用液态材质；底栏独立选择
  el.dataset.surface = prefs.surfaceStyle === "liquid" ? "solid" : prefs.surfaceStyle;
  el.dataset.surfaceStyle = prefs.surfaceStyle;
  el.dataset.mobileDock = readMobileDockStyle();
  const refractionOn =
    el.dataset.mobileDock === "liquid" &&
    readLiquidRefraction() &&
    supportsBackdropSvgRefraction() &&
    syncLiquidRefractionFilter(true);
  if (!refractionOn) syncLiquidRefractionFilter(false);
  el.dataset.liquidRefraction = refractionOn ? "on" : "off";
  el.dataset.density = prefs.density;
  el.dataset.motion = prefs.motionPreference;
  el.dataset.accent = prefs.accentPreset;
  el.dataset.uiPreset = prefs.uiPreset;
  el.dataset.layout = "hub";
  el.classList.toggle("dark", theme === "dark");
  el.classList.toggle("light", theme === "light");
  el.style.colorScheme = theme;
  Object.entries({
    "--background": "var(--bg-deep)",
    "--foreground": "var(--text)",
    "--muted": "var(--text-muted)",
    "--surface": "var(--bg-card)",
    "--surface-foreground": "var(--text)",
    "--surface-secondary": "var(--bg-muted)",
    "--surface-secondary-foreground": "var(--text)",
    "--surface-tertiary": "var(--bg-elev)",
    "--surface-tertiary-foreground": "var(--text)",
    "--overlay": "var(--bg-card)",
    "--overlay-foreground": "var(--text)",
    "--default": "var(--bg-elev)",
    "--default-foreground": "var(--text)",
    "--accent-foreground": "var(--accent-contrast)",
    "--focus": "var(--accent)",
    "--warning": "var(--warn)",
    "--field-background": "var(--control-bg)",
    "--field-foreground": "var(--text)",
    "--field-placeholder": "var(--text-muted)",
    "--field-border": "var(--control-border)",
  }).forEach(([name, value]) => el.style.setProperty(name, value));
  applyFontPreference(prefs.fontMode, prefs.customFontFamily);
  applyRadiusCssVars(el, prefs.controlRadius);
  applyShadcnAccentVars(el, prefs.accentPreset, prefs.customAccent, theme, prefs.uiPreset);
  const blur = prefs.glassBlur;
  const saturate = 1.08 + ((blur - 8) / 32) * 0.18;
  const glassPct = Math.round(prefs.cardGlassOpacity * 100);
  el.style.setProperty("--surface-blur", `${blur}px`);
  el.style.setProperty("--card-glass-opacity", String(prefs.cardGlassOpacity));
  el.style.setProperty("--shell-glass-pct", `${glassPct}%`);
  el.style.setProperty("--card-glass-pct", `${glassPct}%`);
  el.style.setProperty("--glass-saturate", saturate.toFixed(2));
  el.style.setProperty("--shadow-intensity", String(clampShadowIntensity(prefs.shadowIntensity)));
}

let _systemThemeWatcherInstalled = false;

/**
 * 监听系统深浅色切换：主题为 system 时实时重应用主题。
 * 仅安装一次；写入偏好或手动切主题时由 writePrefs 自行重应用。
 */
export function installSystemThemeWatcher(): void {
  if (_systemThemeWatcherInstalled || typeof window === "undefined") return;
  _systemThemeWatcherInstalled = true;
  const mql = window.matchMedia("(prefers-color-scheme: dark)");
  const onChange = () => {
    if (readPrefs().theme !== "system") return;
    applyShellTheme();
  };
  mql.addEventListener("change", onChange);
  window.addEventListener("storage", event => {
    if (event.key === MOBILE_DOCK_KEY || event.key === null) applyShellTheme();
  });
}
