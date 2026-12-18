import { ImagePlus, RotateCcw } from "lucide-react";
import { useRef, useState } from "react";
import PrefsSettingCard from "@/components/PrefsSettingCard";
import { Button } from "@/components/ui/button";
import { useWallpaperPrefs } from "@/hooks/useWallpaperPrefs";
import { readWallpaperFile, resetWallpaper, writeWallpaper, type WallpaperPrefs, type WallpaperPreset } from "@/theme/wallpaperPrefs";

export default function WallpaperSettings() {
  const prefs = useWallpaperPrefs();
  const inputRef = useRef<HTMLInputElement>(null);
  const request = useRef(0);
  const enabled = Boolean(prefs.image || prefs.preset !== "none");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function patch(value: Partial<WallpaperPrefs>) {
    setError(writeWallpaper(value) ? "" : "浏览器存储不足或不可用，原背景未更改");
  }
  async function load(file: File) {
    const id = ++request.current;
    setBusy(true);
    setError("");
    try {
      const image = await readWallpaperFile(file);
      if (request.current === id) patch({ image, preset: "none" });
    } catch (err) {
      if (request.current === id) setError(err instanceof Error ? err.message : "图片读取失败");
    } finally {
      if (request.current === id) setBusy(false);
    }
  }
  function reset() {
    ++request.current;
    setBusy(false);
    setError(resetWallpaper() ? "" : "未能清除浏览器背景设置");
  }
  return (
    <PrefsSettingCard title="自定义背景" lead="仅存在此浏览器，不上传服务器；PNG、JPEG、WebP，最大 2 MB" wide
      headerAction={<Button type="button" size="sm" variant="outline" icon={RotateCcw} disabled={!enabled && !busy}
        onClick={reset}>清除背景</Button>}>
      <div className="prefs-wallpaper">
        <div className="prefs-wallpaper__preview">
          {prefs.image ? <img src={prefs.image} alt="当前背景图预览" style={{ objectFit: prefs.fit }} /> : prefs.preset !== "none" ? <div className="prefs-wallpaper__swatch" data-preset={prefs.preset} aria-label="当前渐变背景预览" /> : <span className="muted">未设置背景</span>}
          <input ref={inputRef} className="sr-only" type="file" aria-label="背景图片文件" accept="image/png,image/jpeg,image/webp" tabIndex={-1}
            onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (file) void load(file); }} />
          <Button type="button" size="sm" variant="outline" icon={ImagePlus} onClick={() => inputRef.current?.click()}>
            {busy ? "更换图片" : prefs.image ? "更换图片" : "选择图片"}
          </Button>
          <span className="sr-only" role="status">{busy ? "正在读取图片" : enabled ? "背景已设置" : "使用默认背景"}</span>
          <div className="prefs-appearance__field">
            <div className="prefs-appearance__label">预设背景</div>
            <div className="prefs-segment prefs-segment--fill" role="group" aria-label="预设背景">
              {([["none", "无背景"], ["ice", "冰雾"], ["slate", "灰蓝"], ["night", "夜色"]] satisfies [WallpaperPreset, string][]).map(([value, label]) =>
                <button key={value} type="button" aria-pressed={!prefs.image && prefs.preset === value}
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
            <input id="wallpaper-blur" className="inp" type="range" min={0} max={24} value={prefs.blur} disabled={!prefs.image}
              aria-valuetext={`${prefs.blur}px`} onChange={(e) => patch({ blur: Number(e.currentTarget.value) })}/>
          </div>
          <div className="prefs-form-field prefs-form-field--range">
            <label htmlFor="wallpaper-scrim" className="prefs-form-field__label">主题遮罩 <span className="muted">{prefs.scrim}%</span></label>
            <input id="wallpaper-scrim" className="inp" type="range" min={75} max={95} value={prefs.scrim} disabled={!enabled}
              aria-valuetext={`${prefs.scrim}%`} onChange={(e) => patch({ scrim: Number(e.currentTarget.value) })}/>
            <p className="muted prefs-appearance__hint">保留至少 75% 主题遮罩，保证文字与控件清晰</p>
          </div>
        </div>
      </div>
      {error ? <p className="alert alert--err" role="alert">{error}</p> : null}
    </PrefsSettingCard>
  );
}
