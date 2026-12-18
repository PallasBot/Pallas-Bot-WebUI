// Legacy browser cache; authenticated sync stores server image bytes separately.
export const WALLPAPER_KEY = "pallas_console_wallpaper_v1";
const CHANGE = "pallas:wallpaper-preference";
export const MAX_WALLPAPER_BYTES = 2 * 1024 * 1024;
const MAX_DATA_LENGTH = Math.ceil(MAX_WALLPAPER_BYTES / 3) * 4 + 64;
const MAX_PIXELS = 16_000_000;
export type WallpaperPreset = "none" | "ice" | "slate" | "night";
export type WallpaperStyle = Omit<WallpaperPrefs, "image">;
export type WallpaperPrefs = { image: string; preset: WallpaperPreset; fit: "cover" | "contain"; blur: number; scrim: number };
export const WALLPAPER_DEFAULTS: Readonly<WallpaperPrefs> = { image: "", preset: "none", fit: "cover", blur: 0, scrim: 80 };

const dataPattern = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

function hasImageSignature(mime: string, bytes: Uint8Array): boolean {
  if (mime === "png") return [137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => bytes[i] === byte);
  if (mime === "jpeg") return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (mime === "webp") return bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  return false;
}
export function isWallpaperData(value: unknown): value is string {
  if (typeof value !== "string" || !value || value.length > MAX_DATA_LENGTH) return false;
  const match = dataPattern.exec(value);
  if (!match) return false;
  const payload = match[2];
  if (payload.length % 4 !== 0 || payload.length / 4 * 3 - (payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0) > MAX_WALLPAPER_BYTES) return false;
  try {
    return hasImageSignature(match[1], Uint8Array.from(atob(payload.slice(0, 16)), (char) => char.charCodeAt(0)));
  } catch { return false; }
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;
}
export function normalizeWallpaper(value: unknown): WallpaperPrefs {
  const input = value && typeof value === "object" ? value as Partial<WallpaperPrefs> : {};
  return {
    image: isWallpaperData(input.image) ? input.image : "",
    preset: input.preset === "ice" || input.preset === "slate" || input.preset === "night" ? input.preset : "none",
    fit: input.fit === "contain" ? "contain" : "cover",
    blur: clamp(input.blur, 0, 24, WALLPAPER_DEFAULTS.blur),
    scrim: clamp(input.scrim, 75, 95, WALLPAPER_DEFAULTS.scrim),
  };
}

export function readWallpaperSnapshot(): string {
  try { return localStorage.getItem(WALLPAPER_KEY) ?? ""; } catch { return ""; }
}
export function parseWallpaperSnapshot(raw: string): WallpaperPrefs {
  try { return normalizeWallpaper(JSON.parse(raw)); } catch { return { ...WALLPAPER_DEFAULTS }; }
}
let writer: ((patch: Partial<WallpaperStyle>) => void) | null = null;
let managed: WallpaperPrefs | null = null;
let cachedRaw: string | null = null;
let cachedView: WallpaperPrefs = { ...WALLPAPER_DEFAULTS };

export function readWallpaperView(): WallpaperPrefs {
  if (managed) return managed;
  const raw = readWallpaperSnapshot();
  if (raw !== cachedRaw) { cachedRaw = raw; cachedView = parseWallpaperSnapshot(raw); }
  return cachedView;
}
export function setWallpaperSyncWriter(next: ((patch: Partial<WallpaperStyle>) => void) | null) {
  const current = readWallpaperView();
  writer = next;
  managed = next ? current : null;
  window.dispatchEvent(new Event(CHANGE));
}
export function applyManagedWallpaper(view: WallpaperPrefs, persist: boolean, clearLegacyImage = false) {
  if (persist) {
    // Never persist a server Blob URL, only non-sensitive display settings.
    const legacy = parseWallpaperSnapshot(readWallpaperSnapshot());
    try {
      localStorage.setItem(WALLPAPER_KEY, JSON.stringify({ ...view, image: clearLegacyImage ? "" : legacy.image }));
    } catch { /* display confirmed state from memory even when cache is blocked */ }
  }
  if (writer) managed = view;
  window.dispatchEvent(new Event(CHANGE));
}
export function writeWallpaper(patch: Partial<WallpaperPrefs>): boolean {
  if (writer && managed) {
    if (patch.image) return false;
    const { image: _image, ...style } = patch;
    managed = { ...managed, ...style, image: style.preset !== undefined ? "" : managed.image };
    writer(style);
    window.dispatchEvent(new Event(CHANGE));
    return true;
  }
  const next = normalizeWallpaper({ ...parseWallpaperSnapshot(readWallpaperSnapshot()), ...patch });
  try {
    localStorage.setItem(WALLPAPER_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(CHANGE));
    return true;
  } catch { return false; }
}
export function resetWallpaper(): boolean {
  if (writer) return writeWallpaper({ ...WALLPAPER_DEFAULTS });
  try {
    localStorage.removeItem(WALLPAPER_KEY);
    window.dispatchEvent(new Event(CHANGE));
    return true;
  } catch { return false; }
}
export function subscribeWallpaper(listener: () => void): () => void {
  const storage = (event: StorageEvent) => { if (event.key === WALLPAPER_KEY || event.key === null) listener(); };
  window.addEventListener(CHANGE, listener);
  window.addEventListener("storage", storage);
  return () => {
    window.removeEventListener(CHANGE, listener);
    window.removeEventListener("storage", storage);
  };
}

export function readWallpaperFile(file: File): Promise<string> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || !file.size || file.size > MAX_WALLPAPER_BYTES) {
    return Promise.reject(new Error("仅支持不超过 2 MB 的 PNG、JPEG、WebP 图片"));
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("无法读取图片"));
    reader.onload = () => {
      const data = reader.result;
      if (!isWallpaperData(data)) { reject(new Error("图片格式无效")); return; }
      const image = new Image();
      image.onerror = () => reject(new Error("图片无法解码"));
      image.onload = () => {
        if (image.naturalWidth * image.naturalHeight > MAX_PIXELS || !image.naturalWidth || !image.naturalHeight) {
          reject(new Error("图片尺寸过大，最多 1600 万像素"));
        } else resolve(data);
      };
      image.src = data;
    };
    reader.readAsDataURL(file);
  });
}
