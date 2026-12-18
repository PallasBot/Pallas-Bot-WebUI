import type { CSSProperties } from "react";
import { useWallpaperPrefs } from "@/hooks/useWallpaperPrefs";
import "@/styles/console/wallpaper.css";

export default function ConsoleWallpaper() {
  const prefs = useWallpaperPrefs();
  if (!prefs.image && prefs.preset === "none") return null;
  return (
    <div className="console-wallpaper" data-preset={prefs.image ? "none" : prefs.preset} aria-hidden style={{
      "--wallpaper-scrim": `${prefs.scrim}%`,
    } as CSSProperties}>
      {prefs.image ? <img src={prefs.image} alt="" draggable={false} style={{ objectFit: prefs.fit, filter: `blur(${prefs.blur}px)` }} /> : null}
    </div>
  );
}
