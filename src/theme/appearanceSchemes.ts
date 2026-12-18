import type { PrefsSlice } from "./applyShellTheme";

type AppearanceScheme = Pick<PrefsSlice, "theme" | "surfaceStyle" | "sidebarLayout">;

export const APPEARANCE_SCHEMES = {
  clear: { label: "清爽", description: "浅色 · 贴边", prefs: { theme: "light", surfaceStyle: "solid", sidebarLayout: "docked" } },
  immersive: { label: "沉浸", description: "玻璃 · 悬浮", prefs: { theme: "dark", surfaceStyle: "glass", sidebarLayout: "floating" } },
  minimal: { label: "极简", description: "系统 · 简线", prefs: { theme: "system", surfaceStyle: "solid", sidebarLayout: "line" } },
} as const satisfies Record<string, { label: string; description: string; prefs: AppearanceScheme }>;

export function activeAppearanceScheme(prefs: AppearanceScheme): keyof typeof APPEARANCE_SCHEMES | null {
  const entries = Object.entries(APPEARANCE_SCHEMES) as Array<[keyof typeof APPEARANCE_SCHEMES, { prefs: AppearanceScheme }]>;
  return entries.find(([, { prefs: scheme }]) =>
    prefs.theme === scheme.theme && prefs.surfaceStyle === scheme.surfaceStyle && prefs.sidebarLayout === scheme.sidebarLayout,
  )?.[0] ?? null;
}
