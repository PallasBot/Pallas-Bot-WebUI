import { useSyncExternalStore } from "react";
import { readWallpaperView, subscribeWallpaper, WALLPAPER_DEFAULTS } from "@/theme/wallpaperPrefs";

export function useWallpaperPrefs() {
  return useSyncExternalStore(subscribeWallpaper, readWallpaperView, () => WALLPAPER_DEFAULTS);
}
