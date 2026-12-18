import { isAxiosError } from "axios";
import { pushConsoleToast } from "@/utils/consoleToast";
import { axiosErrorDetail } from "@/api/http";
import { deleteUiWallpaper, fetchUiPreferences, fetchUiWallpaperImage, patchUiPreferences, uploadUiWallpaper, type UiPreferences, type UiPreferencesPatch } from "@/api/uiPreferences";
import { applyManagedPrefs, readLocalPrefs, readPrefs, setPrefsSyncWriter, writePrefs } from "@/theme/applyShellTheme";
import { applyManagedWallpaper, isWallpaperData, parseWallpaperSnapshot, readWallpaperSnapshot, readWallpaperView, setWallpaperSyncWriter, writeWallpaper } from "@/theme/wallpaperPrefs";

type SyncState = { mode: "checking" | "server" | "legacy" | "error"; busy: boolean; error: string; imageError: string; hasImage: boolean; notice: string; customAccentSupported: boolean; fontPreferencesSupported: boolean };
const idle: SyncState = { mode: "legacy", busy: false, error: "", imageError: "", hasImage: false, notice: "", customAccentSupported: false, fontPreferencesSupported: false };
const MIGRATION_KEY = "pallas_console_wallpaper_migration_v1";
function readMigrationMarker(): string | null {
  try { return localStorage.getItem(MIGRATION_KEY); } catch { return null; }
}
function saveMigrationMarker(revision: string | null) {
  if (!revision) return;
  try { localStorage.setItem(MIGRATION_KEY, revision); } catch { /* retry is still safe within this session */ }
}
function clearMigrationMarker() {
  try { localStorage.removeItem(MIGRATION_KEY); } catch { /* ignore */ }
}
let state = idle;
let session: Session | null = null;
const listeners = new Set<() => void>();
export function readUiPreferencesSync(): SyncState { return state; }
export function subscribeUiPreferencesSync(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
// Keep the last unresolved notices across transient retry/focus updates. A successful
// sync clears them so a genuinely new incident can notify again.
const notified = { error: "", imageError: "", notice: "" };
function updateState(patch: Partial<SyncState>) {
  state = { ...state, ...patch };
  for (const key of ["error", "imageError", "notice"] as const) {
    const message = state[key];
    if (message && message !== notified[key]) {
      pushConsoleToast(message, key === "notice" ? "warn" : "err");
      notified[key] = message;
    } else if (!message && !state.busy) {
      notified[key] = "";
    }
  }
  listeners.forEach((listener) => listener());
}

function status(error: unknown) {
  return isAxiosError(error) ? error.response?.status : undefined;
}
/** Never expose proxy/server exception bodies to an upload notification. */
function wallpaperFailureMessage(error: unknown): string {
  switch (status(error)) {
    case 413: return "图片超过服务端或反向代理允许的上传大小；若图片小于 20 MB，请检查反向代理请求体限制";
    case 401: case 403: return "背景操作未获授权，请检查登录状态与权限";
    case 400: case 415: case 422: return "图片格式、内容或尺寸不受支持，请选择有效图片";
    case 409: return "背景已在其他客户端更改，请重新确认后操作";
    case 404: return "当前 Bot 不支持背景操作，请检查版本";
    case 429: return "背景操作过于频繁，请稍后重试";
    case 507: return "服务器存储空间不足，原背景未更改";
    default:
      if (error instanceof Error && error.message === "背景已在其他客户端更换，请重新确认后删除") return error.message;
      return "背景操作失败，请检查服务连接或稍后重试";
  }
}
function empty(p: UiPreferencesPatch) {
  return !Object.keys(p.prefs ?? {}).length && !Object.keys(p.wallpaper ?? {}).length;
}
function merge(a: UiPreferencesPatch, b: UiPreferencesPatch): UiPreferencesPatch {
  return { prefs: { ...a.prefs, ...b.prefs }, wallpaper: { ...a.wallpaper, ...b.wallpaper } };
}
type Conflicts = { prefs: string[]; wallpaper: string[] };
function conflictingFields(previous: UiPreferences, next: UiPreferences, patch: UiPreferencesPatch): Conflicts {
  const conflicts: Conflicts = { prefs: [], wallpaper: [] };
  for (const group of ["prefs", "wallpaper"] as const) {
    const fields = patch[group] as Record<string, unknown> | undefined;
    if (!fields) continue;
    const before = previous[group] as unknown as Record<string, unknown>;
    const after = next[group] as unknown as Record<string, unknown>;
    for (const key of Object.keys(fields)) {
      if (!Object.is(before[key], after[key]) && !Object.is(after[key], fields[key])) conflicts[group].push(key);
    }
  }
  if (patch.prefs?.accentPreset !== undefined && patch.prefs.customAccent !== undefined &&
    conflicts.prefs.some((key) => key === "accentPreset" || key === "customAccent")) {
    conflicts.prefs = [...new Set([...conflicts.prefs, "accentPreset", "customAccent"])];
  }
  if (patch.prefs?.fontMode !== undefined && patch.prefs.customFontFamily !== undefined &&
    conflicts.prefs.some((key) => key === "fontMode" || key === "customFontFamily")) {
    conflicts.prefs = [...new Set([...conflicts.prefs, "fontMode", "customFontFamily"])];
  }
  return conflicts;
}
function withoutConflicts(patch: UiPreferencesPatch, conflicts: Conflicts): UiPreferencesPatch {
  const next: UiPreferencesPatch = {
    prefs: patch.prefs ? { ...patch.prefs } : undefined,
    wallpaper: patch.wallpaper ? { ...patch.wallpaper } : undefined,
  };
  for (const key of conflicts.prefs) delete (next.prefs as Record<string, unknown>)[key];
  for (const key of conflicts.wallpaper) delete (next.wallpaper as Record<string, unknown>)[key];
  return next;
}

function legacyFile(data: string): File | null {
  if (!isWallpaperData(data)) return null;
  const [head, encoded] = data.split(",", 2);
  const mime = head.slice(5, head.indexOf(";"));
  return new File([Uint8Array.from(atob(encoded), (ch) => ch.charCodeAt(0))], "legacy-background", { type: mime });
}

type Session = {
  stop: () => void;
  retry: () => void;
  upload: (file: File) => Promise<void>;
  remove: () => Promise<void>;
};

export function startUiPreferencesSync(): () => void {
  session?.stop();
  updateState({ mode: "checking", busy: true, error: "", imageError: "", hasImage: false, notice: "", customAccentSupported: false, fontPreferencesSupported: false });
  const abort = new AbortController();
  const signal = abort.signal;
  const localPrefs = readLocalPrefs();
  const localWallpaper = parseWallpaperSnapshot(readWallpaperSnapshot());
  let canonical: UiPreferences | null = null;
  let pending: UiPreferencesPatch = {};
  let inFlight: UiPreferencesPatch = {};
  let chain = Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let imageUrl = "";
  let imageRevision = "";
  let imageRequest = 0;
  let loadingRevision = "";
  let migration: { file: File; revision: string | null } | null = null;

  function enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const next = chain.then(async () => {
      if (signal.aborted) throw new Error("控制台已关闭");
      return operation();
    });
    chain = next.then(() => {}, () => {});
    return next;
  }
  function revokeImage() {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = "";
    imageRevision = "";
  }
  function paint(persist = false, clearLegacyImage = false) {
    if (!canonical || signal.aborted) return;
    const explicit = merge(inFlight, pending);
    if (persist) {
      applyManagedPrefs(canonical.prefs, true);
      applyManagedWallpaper({ ...canonical.wallpaper, image: "" }, true, clearLegacyImage);
    }
    applyManagedPrefs({ ...canonical.prefs, ...explicit.prefs }, false);
    const hasPresetPatch = explicit.wallpaper?.preset !== undefined;
    applyManagedWallpaper({
      ...canonical.wallpaper,
      ...explicit.wallpaper,
      image: hasPresetPatch ? "" : imageUrl || (migration ? localWallpaper.image : ""),
    }, false);
  }
  function accept(next: UiPreferences, clearLegacyImage = false) {
    if (signal.aborted) return;
    canonical = next;
    if (next.customAccentSupported === false && pending.prefs) {
      delete pending.prefs.customAccent;
      if (pending.prefs.accentPreset === "custom") delete pending.prefs.accentPreset;
    }
    if (next.fontPreferencesSupported === false && pending.prefs) {
      delete pending.prefs.fontMode;
      delete pending.prefs.customFontFamily;
    }
    updateState({ hasImage: Boolean(next.wallpaper.image), customAccentSupported: next.customAccentSupported !== false,
      fontPreferencesSupported: next.fontPreferencesSupported !== false });
    const revision = next.wallpaper.image?.revision;
    if (!revision) {
      ++imageRequest;
      loadingRevision = "";
      revokeImage();
      updateState({ imageError: "" });
    } else if (revision !== imageRevision && revision !== loadingRevision) {
      loadingRevision = revision;
      const request = ++imageRequest;
      void fetchUiWallpaperImage(revision, signal).then((blob) => {
        if (signal.aborted || request !== imageRequest || canonical?.wallpaper.image?.revision !== revision) return;
        const url = URL.createObjectURL(blob);
        loadingRevision = "";
        revokeImage();
        imageUrl = url;
        imageRevision = revision;
        updateState({ imageError: "" });
        paint();
      }).catch((error) => {
        if (!signal.aborted && request === imageRequest) {
          loadingRevision = "";
          updateState({ imageError: status(error) === 401 || status(error) === 403 ? "背景读取未获授权，请检查登录状态" : "背景图片加载失败" });
        }
      });
    }
    paint(true, clearLegacyImage);
  }

  async function migrateImage(next: UiPreferences, file: File): Promise<boolean> {
    migration = { file, revision: next.revision };
    saveMigrationMarker(next.revision);
    accept(next);
    try {
      const result = await uploadUiWallpaper(next.revision, file, signal);
      if (signal.aborted) return false;
      migration = null;
      clearMigrationMarker();
      accept(result, true);
      return true;
    } catch {
      if (signal.aborted) return false;
      // POST response can be lost after commit. Inspect canonical state rather
      // than replaying a stale upload or deleting the legacy original blindly.
      try {
        const verified = await fetchUiPreferences(signal);
        if (signal.aborted) return false;
        if (verified.revision !== next.revision || verified.wallpaper.image) {
          migration = null;
          clearMigrationMarker();
          accept(verified);
          updateState({ mode: "server", busy: false, error: "服务器背景已变化；原浏览器图片保留，未重复上传" });
          return false;
        }
        accept(verified);
      } catch { /* retain exact-revision marker for explicit safe retry */ }
      updateState({ mode: "server", busy: false, error: "旧背景尚未迁移；重试前不会删除原图片" });
      return false;
    }
  }

  async function fetchInitial() {
    updateState({ mode: "checking", busy: true, error: "" });
    try {
      let next: UiPreferences;
      try { next = await fetchUiPreferences(signal); }
      catch (error) {
        if (signal.aborted) return;
        if (status(error) !== 404) throw error;
        const optimisticPrefs = readPrefs();
        const optimisticWallpaper = readWallpaperView();
        pending = {};
        inFlight = {};
        canonical = null;
        setPrefsSyncWriter(null);
        setWallpaperSyncWriter(null);
        writePrefs(optimisticPrefs);
        writeWallpaper(optimisticWallpaper);
        updateState({ mode: "legacy", busy: false, error: "" });
        return;
      }
      if (signal.aborted) return;
      if (!next.initialized) {
        // CAS at revision=null ensures a competing initialized server wins.
        const { image, ...wallpaper } = localWallpaper;
        try {
          const prefs = { ...localPrefs } as Partial<typeof localPrefs>;
          if (next.customAccentSupported === false) {
            delete prefs.customAccent;
            if (prefs.accentPreset === "custom") prefs.accentPreset = "violet";
          }
          if (next.fontPreferencesSupported === false) {
            delete prefs.fontMode;
            delete prefs.customFontFamily;
          }
          next = await patchUiPreferences(next.revision, { prefs, wallpaper }, signal);
          if (signal.aborted) return;
          const file = legacyFile(image);
          if (file) {
            if (!(await migrateImage(next, file))) return;
            next = canonical!;
          }
        } catch (error) {
          if (status(error) !== 409) throw error;
          next = await fetchUiPreferences(signal);
        }
      }
      const marker = readMigrationMarker();
      if (marker) {
        const file = legacyFile(localWallpaper.image);
        if (file && next.initialized && next.revision === marker && !next.wallpaper.image) {
          if (!(await migrateImage(next, file))) return;
          next = canonical!;
        } else clearMigrationMarker();
      }
      accept(next);
      if (!signal.aborted) {
        updateState({ mode: "server", busy: false, error: "" });
        schedule();
      }
    } catch (error) {
      if (!signal.aborted) updateState({ mode: "error", busy: false, error: axiosErrorDetail(error) || "服务器偏好读取失败" });
    }
  }

  async function flush() {
    if (signal.aborted || !canonical || migration || empty(pending)) return;
    let batch = pending;
    pending = {};
    inFlight = batch;
    let notice = "";
    updateState({ mode: "server", busy: true, error: "", notice: "" });
    try {
      let result: UiPreferences;
      try { result = await patchUiPreferences(canonical.revision, batch, signal); }
      catch (error) {
        if (status(error) !== 409) throw error;
        const previous = canonical;
        const fresh = await fetchUiPreferences(signal);
        const kept = withoutConflicts(batch, conflictingFields(previous, fresh, batch));
        inFlight = {};
        accept(fresh);
        if (empty(kept)) {
          if (Object.keys(batch.prefs ?? {}).length || Object.keys(batch.wallpaper ?? {}).length) {
            notice = "设置已在其他客户端修改，未覆盖冲突项；请重新确认后调整";
          }
          updateState({ busy: false, error: "", notice });
          return;
        }
        if (Object.keys(kept.prefs ?? {}).length !== Object.keys(batch.prefs ?? {}).length ||
          Object.keys(kept.wallpaper ?? {}).length !== Object.keys(batch.wallpaper ?? {}).length) {
          notice = "部分设置已在其他客户端修改，冲突项未覆盖；请重新确认后调整";
        }
        batch = kept;
        inFlight = batch;
        paint();
        // Retry only fields not changed concurrently on the server, once.
        result = await patchUiPreferences(canonical!.revision, batch, signal);
      }
      inFlight = {};
      accept(result, batch.wallpaper?.preset !== undefined);
      if (!signal.aborted) updateState({ busy: false, error: "", notice });
    } catch (error) {
      pending = merge(batch, pending);
      inFlight = {};
      paint();
      if (!signal.aborted) updateState({ busy: false, error: axiosErrorDetail(error) || "偏好保存失败", notice: "" });
      throw error;
    }
  }
  function schedule() {
    clearTimeout(timer);
    if (!canonical || migration || state.error || empty(pending) || signal.aborted) return;
    updateState({ busy: true });
    timer = setTimeout(() => {
      void enqueue(flush).then(schedule).catch(() => {});
    }, 250);
  }
  setPrefsSyncWriter((prefs) => { pending = merge(pending, { prefs }); schedule(); });
  setWallpaperSyncWriter((wallpaper) => {
    if (migration && wallpaper.preset !== undefined) {
      migration = null;
      clearMigrationMarker();
      updateState({ error: "" });
    }
    pending = merge(pending, { wallpaper });
    schedule();
  });
  void enqueue(fetchInitial).catch(() => {});
  async function refresh() {
    if (signal.aborted || state.mode === "legacy") return;
    if (!canonical) { await fetchInitial(); return; }
    updateState({ busy: true, error: "" });
    try {
      const next = await fetchUiPreferences(signal);
      if (migration && next.revision !== migration.revision) {
        migration = null;
        clearMigrationMarker();
        accept(next);
        updateState({ busy: false, error: "服务端偏好已更改，原浏览器图片保留，未覆盖服务器" });
        return;
      }
      accept(next);
      if (migration && !(await migrateImage(next, migration.file))) return;
      if (!empty(pending)) await flush();
      else updateState({ busy: false, error: "" });
    } catch (error) {
      if (!signal.aborted) updateState({ busy: false, error: axiosErrorDetail(error) || "服务器偏好同步失败" });
    }
  }
  function retry() {
    clearTimeout(timer);
    void enqueue(refresh).then(schedule).catch(() => {});
  }
  function focus() {
    if (!state.busy && state.mode !== "legacy") retry();
  }
  window.addEventListener("focus", focus);

  async function imageMutation(file?: File) {
    clearTimeout(timer);
    return enqueue(async () => {
      if (!canonical || state.mode !== "server") throw new Error("请先完成服务器偏好同步");
      if (migration) { migration = null; clearMigrationMarker(); updateState({ error: "" }); }
      if (!empty(pending)) await flush();
      if (file && (!file.size || file.size > 20 * 1024 * 1024)) throw new Error("图片不能为空且不能超过 20 MB");
      updateState({ busy: true, error: "" });
      const previousImage = canonical.wallpaper.image?.revision;
      try {
        const mutate = () => file
          ? uploadUiWallpaper(canonical!.revision, file, signal)
          : deleteUiWallpaper(canonical!.revision, signal);
        let next: UiPreferences;
        try { next = await mutate(); }
        catch (error) {
          if (status(error) !== 409) throw error;
          accept(await fetchUiPreferences(signal));
          if (!file && previousImage !== canonical?.wallpaper.image?.revision) {
            throw new Error("背景已在其他客户端更换，请重新确认后删除");
          }
          next = await mutate();
        }
        accept(next, true);
        if (!signal.aborted) updateState({ busy: false, error: "" });
      } catch (error) {
        const message = wallpaperFailureMessage(error);
        if (!signal.aborted) updateState({ busy: false, error: message });
        throw new Error(message);
      } finally { schedule(); }
    });
  }

  const own: Session = {
    stop() {
      if (signal.aborted) return;
      abort.abort();
      clearTimeout(timer);
      ++imageRequest;
      revokeImage();
      window.removeEventListener("focus", focus);
      if (session === own) {
        setPrefsSyncWriter(null);
        setWallpaperSyncWriter(null);
        session = null;
        updateState(idle);
      }
    },
    retry,
    upload: (file) => imageMutation(file),
    remove: () => imageMutation(),
  };
  session = own;
  return () => own.stop();
}

export function stopUiPreferencesSync() { session?.stop(); }
export function retryUiPreferences() { session?.retry(); }
export function uploadServerWallpaper(file: File) {
  return session?.upload(file) ?? Promise.reject(new Error("服务器偏好尚未连接"));
}
export function deleteServerWallpaper() {
  return session?.remove() ?? Promise.reject(new Error("服务器偏好尚未连接"));
}
