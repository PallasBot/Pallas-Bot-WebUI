import { ImagePlus, RotateCcw } from "lucide-react";
import { useRef, useState } from "react";
import PrefsSettingCard from "@/components/PrefsSettingCard";
import { Button } from "@/components/ui/button";
import { pushConsoleToast } from "@/utils/consoleToast";
import { useWallpaperPrefs } from "@/hooks/useWallpaperPrefs";
import { useUiPreferencesSync } from "@/hooks/useUiPreferencesSync";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import { deleteServerWallpaper, readUiPreferencesSync, uploadServerWallpaper } from "@/theme/uiPreferencesSync";
import { readWallpaperFile, resetWallpaper, writeWallpaper, type WallpaperPrefs, type WallpaperPreset } from "@/theme/wallpaperPrefs";

export default function WallpaperSettings() {
  const prefs = useWallpaperPrefs();
  const sync = useUiPreferencesSync();
  const legacyRanges = sync.mode === "server" && !sync.customAccentSupported;
  const { confirm, confirmDialog } = useConsoleConfirm();
  const legacy = sync.mode === "legacy";
  const serverReady = sync.mode === "server";
  const uploadBlocked = !legacy && (!serverReady || sync.busy);
  const inputRef = useRef<HTMLInputElement>(null);
  const request = useRef(0);
  const enabled = Boolean(prefs.image || prefs.preset !== "none" || sync.hasImage);
  const [busy, setBusy] = useState(false);
  function patch(value: Partial<WallpaperPrefs>) {
    if (!writeWallpaper(value)) pushConsoleToast("浏览器存储不足或不可用，原背景未更改", "err");
  }
  async function load(file: File) {
    const id = ++request.current;
    setBusy(true);
    try {
      if (legacy) {
        const image = await readWallpaperFile(file);
        if (request.current === id) patch({ image, preset: "none" });
      } else {
        await uploadServerWallpaper(file);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "图片读取失败";
      if (request.current === id && (legacy || readUiPreferencesSync().error !== message)) pushConsoleToast(message, "err");
    } finally {
      if (request.current === id) setBusy(false);
    }
  }
  async function reset() {
    if (legacy) {
      ++request.current;
      setBusy(false);
      if (!resetWallpaper()) pushConsoleToast("未能清除浏览器背景设置", "err");
      return;
    }
    if (!serverReady || sync.busy || busy) return;
    if (!(await confirm({ title: "清除服务器背景", subtitle: "同一 Bot 的所有客户端将移除当前背景图片", confirmLabel: "清除背景", confirmVariant: "destructive" }))) return;
    const id = ++request.current;
    setBusy(true);
    try {
      if (sync.hasImage) await deleteServerWallpaper();
      else patch({ preset: "none" });
    } catch (err) {
      const message = err instanceof Error ? err.message : "背景清除失败";
      if (request.current === id && readUiPreferencesSync().error !== message) pushConsoleToast(message, "err");
    } finally {
      if (request.current === id) setBusy(false);
    }
  }
  return (
    <PrefsSettingCard cardId="console-background" title="自定义背景" lead={legacy ? "仅本机浏览器；PNG、JPEG、WebP，最大 2 MB" : "最大 20 MB，GIF 仅保留首帧"} wide
      headerAction={<Button type="button" size="sm" variant="outline" icon={RotateCcw} disabled={!enabled && !busy || (!legacy && (uploadBlocked || busy))}
        onClick={() => void reset()}>清除背景</Button>}>
      <div className="prefs-wallpaper">
        <div className="prefs-wallpaper__preview">
          {prefs.image ? <img src={prefs.image} alt="当前背景图预览" style={{ objectFit: prefs.fit }} /> : prefs.preset !== "none" ? <div className="prefs-wallpaper__swatch" data-preset={prefs.preset} aria-label="当前渐变背景预览" /> : <span className="muted">未设置背景</span>}
          <input ref={inputRef} className="sr-only" type="file" aria-label="背景图片文件" accept={legacy ? "image/png,image/jpeg,image/webp" : "image/png,image/jpeg,image/webp,image/avif,image/bmp,image/gif,.png,.jpg,.jpeg,.webp,.avif,.bmp,.gif"} tabIndex={-1}
            onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (file) void load(file); }} />
          <Button type="button" size="sm" variant="outline" icon={ImagePlus} disabled={uploadBlocked || (!legacy && busy)} onClick={() => inputRef.current?.click()}>
            {busy ? "正在处理" : prefs.image || sync.hasImage ? "更换图片" : "选择图片"}
          </Button>
          {!legacy ? <p className="muted prefs-appearance__hint">PNG、JPEG、WebP、AVIF、BMP、GIF</p> : null}
          <span className="sr-only" role="status">{busy ? "正在读取图片" : enabled ? "背景已设置" : "使用默认背景"}</span>
          <div className="prefs-appearance__field">
            <div className="prefs-appearance__label">预设背景</div>
            <div className="prefs-segment prefs-segment--fill" role="group" aria-label="预设背景">
              {([["none", "无背景"], ["ice", "冰雾"], ["slate", "灰蓝"], ["night", "夜色"]] satisfies [WallpaperPreset, string][]).map(([value, label]) =>
                <button key={value} type="button" aria-pressed={!prefs.image && prefs.preset === value} disabled={!legacy && (sync.busy || busy)}
                  className={`prefs-segment__btn${!prefs.image && prefs.preset === value ? " prefs-segment__btn--active" : ""}`}
                  onClick={() => { ++request.current; setBusy(false); patch({ image: "", preset: value }); }}>{label}</button>)}
            </div>
          </div>
        </div>
        <div className="prefs-wallpaper__controls">
          <div className="prefs-appearance__field">
            <div className="prefs-appearance__label">图片适配</div>
            <div className="prefs-segment prefs-segment--fill" role="group" aria-label="图片适配">
              {([["cover", "填充"], ["contain", "完整显示"]] as const).map(([value, label]) =>
                <button key={value} type="button" aria-pressed={prefs.fit === value} disabled={!prefs.image}
                  className={`prefs-segment__btn${prefs.fit === value ? " prefs-segment__btn--active" : ""}`}
                  onClick={() => patch({ fit: value })}>{label}</button>)}
            </div>
          </div>
          <div className="prefs-form-field prefs-form-field--range">
            <label htmlFor="wallpaper-blur" className="prefs-form-field__label">图片模糊 <span className="muted">{prefs.blur}px</span></label>
            <input id="wallpaper-blur" className="inp" type="range" min={0} max={legacyRanges ? 24 : 48} value={prefs.blur} disabled={!prefs.image}
              aria-valuetext={`${prefs.blur}px`} onChange={(e) => patch({ blur: Number(e.currentTarget.value) })}/>
          </div>
          <div className="prefs-form-field prefs-form-field--range">
            <label htmlFor="wallpaper-scrim" className="prefs-form-field__label">主题遮罩 <span className="muted">{prefs.scrim}%</span></label>
            <input id="wallpaper-scrim" className="inp" type="range" min={legacyRanges ? 75 : 0} max={legacyRanges ? 95 : 100} value={prefs.scrim} disabled={!enabled}
              aria-valuetext={`${prefs.scrim}%`} onChange={(e) => patch({ scrim: Number(e.currentTarget.value) })}/>
            <p className="muted prefs-appearance__hint">提高遮罩有助于文字清晰</p>
          </div>
        </div>
      </div>
      {confirmDialog}
    </PrefsSettingCard>
  );
}
