import { useMemo, useSyncExternalStore } from "react";
import { parseWallpaperSnapshot, readWallpaperSnapshot, subscribeWallpaper } from "@/theme/wallpaperPrefs";

export function useWallpaperPrefs() {
  const raw = useSyncExternalStore(subscribeWallpaper, readWallpaperSnapshot, () => "");
  return useMemo(() => parseWallpaperSnapshot(raw), [raw]);
}
