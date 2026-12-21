export type FontMode = "misans" | "system" | "custom";
export const DEFAULT_FONT_MODE: FontMode = "misans";
export const SYSTEM_FONT_STACK = 'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "Noto Sans SC", sans-serif';
const MISANS_FAMILIES = '"Pallas MiSans", "MiSans VF", "MiSansVF", "MiSans"';
const MISANS_FALLBACK = `"Poppins", ${SYSTEM_FONT_STACK}`;
const MISANS_STACK = `${MISANS_FAMILIES}, ${MISANS_FALLBACK}`;
const LOCAL_ALIAS = "Pallas Local UI Font";
const MISANS_ALIASES = ["MiSans VF", "MiSansVF", "MiSans", "MiSans Regular", "MiSans-Regular"];

export function normalizeFontMode(value: unknown): FontMode {
  return value === "system" || value === "custom" ? value : DEFAULT_FONT_MODE;
}

/** One installed font name, not a family list, font source or CSS expression. */
export function normalizeFontFamily(value: unknown): string | null {
  if (typeof value !== "string" || [...value].length > 80 || !/^[\p{L}\p{M}\p{N} ._+&'()-]*$/u.test(value) || /[\r\n\u2028\u2029]/u.test(value)) return null;
  return value.trim();
}
function cssFamily(value: string): string {
  return `"${value.replace(/[\\"]/g, "\\$&")}"`;
}
type FontState = { mode: FontMode; family: string; status: "checking" | "web" | "local" | "system" | "missing" | "unknown"; actual: string };
let state: FontState = { mode: "misans", family: "", status: "checking", actual: "" };
let selectedKey = "";
let generation = 0;
let installedFace: FontFace | null = null;
const listeners = new Set<() => void>();
export const readFontState = () => state;
export function subscribeFontState(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
function publish(next: FontState, stack: string) {
  state = next;
  document.documentElement.style.setProperty("--font-sans", stack);
  listeners.forEach((listener) => listener());
}
function clearAlias() {
  if (installedFace && document.fonts?.delete) document.fonts.delete(installedFace);
  installedFace = null;
}

/** Only explicit names are probed; no enumeration or browser local-font permission. */
export function applyFontPreference(mode: FontMode, family: string, force = false): void {
  const safeFamily = normalizeFontFamily(family) ?? "";
  mode = normalizeFontMode(mode);
  const key = mode + "\0" + safeFamily;
  if (key === selectedKey && !force) return;
  selectedKey = key;
  const request = ++generation;
  clearAlias();
  if (mode === "system") {
    publish({ mode, family: safeFamily, status: "system", actual: "系统默认" }, SYSTEM_FONT_STACK);
    return;
  }
  // Let CSS use an installed or cached MiSans immediately; the probe only confirms availability.
  const preferred = mode === "misans" ? MISANS_STACK : SYSTEM_FONT_STACK;
  publish({ mode, family: safeFamily, status: "checking", actual: mode === "misans" ? "MiSans 优先" : "系统后备" }, preferred);
  const finish = (status: FontState["status"], actual: string, stack: string) => {
    if (request === generation) publish({ mode, family: safeFamily, status, actual }, stack);
  };
  void (async () => {
    if (mode === "misans") {
      try {
        const faces = await document.fonts?.load('500 14px "Pallas MiSans"', "界面字体 Aa");
        if (request !== generation) return;
        if (faces?.length) {
          finish("web", "MiSans", preferred);
          return;
        }
      } catch { /* a failed deployed font can fall back to a local face */ }
    }
    if (typeof FontFace === "undefined" || !document.fonts?.add) {
      finish("unknown", mode === "misans" ? "未确认" : "系统后备", preferred);
      return;
    }
    const names = mode === "misans" ? MISANS_ALIASES : safeFamily ? [safeFamily] : [];
    for (const name of names) {
      try {
        // The installed full/PostScript name may not be its CSS family. Register
        // the successful local face under our own stable alias as a fallback.
        const face = await new FontFace(LOCAL_ALIAS, `local(${cssFamily(name)})`,
          mode === "misans" && (name === "MiSans VF" || name === "MiSansVF") ? { weight: "100 900" } : { weight: "400" }).load();
        if (request !== generation) return;
        document.fonts.add(face);
        installedFace = face;
        finish("local", mode === "misans" ? "MiSans" : safeFamily,
          mode === "misans"
            ? `${MISANS_FAMILIES}, "${LOCAL_ALIAS}", ${MISANS_FALLBACK}`
            : `${cssFamily(name)}, "${LOCAL_ALIAS}", ${SYSTEM_FONT_STACK}`);
        return;
      } catch { /* try another known alias */ }
    }
    finish("missing", mode === "misans" ? "未确认" : "系统后备", preferred);
  })();
}
