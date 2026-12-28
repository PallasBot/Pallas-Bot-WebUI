export type FontMode = "misans" | "system" | "custom";
export const DEFAULT_FONT_MODE: FontMode = "misans";
export const SYSTEM_FONT_STACK = 'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "Noto Sans SC", sans-serif';
const LOCAL_ALIAS = "Pallas Local UI Font";
const MISANS_STACK = `"Pallas MiSans", "MiSans VF", "MiSansVF", "MiSans", "${LOCAL_ALIAS}", "Poppins", ${SYSTEM_FONT_STACK}`;
const MISANS_SOURCES = [
  { source: 'local("MiSans VF"), local("MiSansVF")', weight: "150 700" },
  { source: 'local("MiSans"), local("MiSans Regular"), local("MiSans-Regular")', weight: "400" },
  { source: 'local("MiSans Medium"), local("MiSans-Medium")', weight: "500" },
];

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
type FontState = { mode: FontMode; family: string; status: "checking" | "web" | "local" | "system" | "missing" | "unknown" | "deferred"; actual: string };
let state: FontState = { mode: "misans", family: "", status: "checking", actual: "" };
let selectedKey = "";
let generation = 0;
let deferredGeneration = -1;
let stylesRequest: Promise<void> | null = null;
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

function loadBotStyles(retry: boolean): Promise<void> {
  const href = document.querySelector<HTMLMetaElement>('meta[name="pallas-font-css"]')?.content;
  if (!href) return Promise.resolve();
  if (stylesRequest) return stylesRequest;
  const previous = document.getElementById("pallas-font-css") as HTMLLinkElement | null;
  if (previous && !retry) return Promise.resolve();
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  // Keep the current face alive during a retry after installation or failure.
  if (!previous) link.id = "pallas-font-css";
  stylesRequest = new Promise<void>((resolve) => {
    link.onload = () => {
      previous?.remove();
      link.id = "pallas-font-css";
      resolve();
    };
    link.onerror = () => {
      link.remove();
      resolve();
    };
    document.head.append(link);
  }).finally(() => { stylesRequest = null; });
  return stylesRequest;
}

/** Allow a hot cache to resolve before first render, without blocking a cold connection.
 * A slow initial probe is cached for the next refresh, not swapped into visible text. */
export function waitForInitialFont(maxWaitMs = 600): Promise<void> {
  if (state.status !== "checking") return Promise.resolve();
  const request = generation;
  return new Promise((resolve) => {
    const done = () => { clearTimeout(timer); listeners.delete(onState); resolve(); };
    const onState = () => {
      if (request !== generation || state.status !== "checking") done();
    };
    const timer = setTimeout(() => {
      if (request === generation && state.status === "checking") {
        deferredGeneration = request;
        publish({ ...state, actual: "系统后备" }, SYSTEM_FONT_STACK);
      }
      done();
    }, maxWaitMs);
    listeners.add(onState);
  });
}

/** Only explicit names are probed; no enumeration or browser local-font permission. */
export function applyFontPreference(mode: FontMode, family: string, force = false): void {
  const safeFamily = normalizeFontFamily(family) ?? "";
  mode = normalizeFontMode(mode);
  const key = mode + "\0" + safeFamily;
  const sameSelection = key === selectedKey;
  if (sameSelection && (!force || state.status === "web" || state.status === "checking")) return;
  const retryStyles = force && sameSelection && state.status !== "deferred";
  selectedKey = key;
  const request = ++generation;
  if (!sameSelection) clearAlias();
  if (mode === "system") {
    publish({ mode, family: safeFamily, status: "system", actual: "系统默认" }, SYSTEM_FONT_STACK);
    return;
  }
  // Keep one stack from first paint: self-hosted MiSans first, native faces as fallback.
  const preferred = mode === "misans" ? MISANS_STACK : SYSTEM_FONT_STACK;
  const preserveStack = sameSelection && force;
  const checkingStack = preserveStack
    ? document.documentElement.style.getPropertyValue("--font-sans") || preferred : preferred;
  publish({ mode, family: safeFamily, status: "checking", actual: preserveStack ? state.actual : mode === "misans" ? "MiSans 优先" : "系统后备" }, checkingStack);
  const finish = (status: FontState["status"], actual: string, stack: string) => {
    if (request !== generation) return;
    if (deferredGeneration === request) {
      publish({ mode, family: safeFamily, status: status === "web" || status === "local" ? "deferred" : status,
        actual: "系统后备" }, SYSTEM_FONT_STACK);
      return;
    }
    publish({ mode, family: safeFamily, status, actual }, stack);
  };
  void (async () => {
    if (mode === "misans") {
      try {
        await loadBotStyles(retryStyles);
        if (request !== generation) return;
        const faces = await document.fonts?.load('500 14px "Pallas MiSans"', "界面字体 Aa");
        if (faces?.length) {
          clearAlias();
          finish("web", "MiSans", preferred);
          return;
        }
      } catch { /* fall back to native fonts when the deployed face is unavailable */ }
    }
    const canProbe = typeof FontFace !== "undefined" && !!document.fonts?.add;
    const sources = mode === "misans" ? MISANS_SOURCES
      : safeFamily ? [{ source: `local(${cssFamily(safeFamily)})`, weight: "400" }] : [];
    for (const { source, weight } of canProbe ? sources : []) {
      try {
        const face = await new FontFace(LOCAL_ALIAS, source, { weight }).load();
        if (request !== generation) return;
        // Do not remove the existing local face until its replacement is ready.
        clearAlias();
        document.fonts.add(face);
        installedFace = face;
        finish("local", mode === "misans" ? "MiSans" : safeFamily,
          mode === "misans" ? preferred : `${cssFamily(safeFamily)}, "${LOCAL_ALIAS}", ${SYSTEM_FONT_STACK}`);
        return;
      } catch {
        if (request !== generation) return;
      }
    }
    finish(canProbe ? "missing" : "unknown", mode === "misans" ? "未确认" : "系统后备", preferred);
  })();
}
