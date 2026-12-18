import { ChevronDown, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { changeConsoleLogin } from "@/api/fullConsole";
import { fetchHealth } from "@/api/health";
import { axiosErrorDetail } from "@/api/http";
import { isKnownSetupStatus, setupCheckError, useConsoleSetupStatus } from "@/hooks/useConsoleSetupStatus";
import ConsoleDevModePanel from "@/components/ConsoleDevModePanel";
import PageMasthead from "@/components/PageMasthead";
import PrefsAppearancePreview from "@/components/PrefsAppearancePreview";
import PrefsFontStatus from "@/components/PrefsFontStatus";
import PrefsSettingCard from "@/components/PrefsSettingCard";
import WallpaperSettings from "@/components/WallpaperSettings";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ACCENT_PRESET_OPTIONS } from "@/config/accentPresets";
import { cn } from "@/lib/utils";
import { useUiPreferencesSync } from "@/hooks/useUiPreferencesSync";
import { retryUiPreferences } from "@/theme/uiPreferencesSync";
import { scrollShellMainToElement } from "@/utils/preserveShellScroll";
import { PREFS_DEFAULTS, readPrefs, subscribePrefs, writePrefs, type PrefsSlice } from "@/theme/applyShellTheme";
import { APPEARANCE_SCHEMES, activeAppearanceScheme } from "@/theme/appearanceSchemes";

const APPEARANCE_DEFAULTS = {
  theme: PREFS_DEFAULTS.theme,
  uiPreset: PREFS_DEFAULTS.uiPreset,
  accentPreset: PREFS_DEFAULTS.accentPreset,
  surfaceStyle: PREFS_DEFAULTS.surfaceStyle,
  motionPreference: PREFS_DEFAULTS.motionPreference,
  radius: PREFS_DEFAULTS.radius,
  controlRadius: PREFS_DEFAULTS.controlRadius,
  glassBlur: PREFS_DEFAULTS.glassBlur,
  cardGlassOpacity: PREFS_DEFAULTS.cardGlassOpacity,
  shadowIntensity: PREFS_DEFAULTS.shadowIntensity,
};

function PrefsChoice<T extends string>({
  label, options, value, onChange, allowReselect = false,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
  allowReselect?: boolean;
}) {
  return (
    <div className="prefs-appearance__field">
      <div className="prefs-appearance__label">{label}</div>
      <div className="prefs-segment prefs-segment--fill" role="group" aria-label={label}>
        {options.map(([id, text]) => (
          <button key={id} type="button"
            className={cn("prefs-segment__btn", value === id && "prefs-segment__btn--active")}
            aria-pressed={value === id}
            onClick={() => { if (allowReselect || id !== value) onChange(id); }}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

function PrefsRange({ id, label, value, min, max, step = 1, unit, onChange }: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="prefs-form-field prefs-form-field--range">
      <label htmlFor={id} className="prefs-form-field__label">
        {label} <span className="muted">{value}{unit}</span>
      </label>
      <input id={id} className="inp" type="range" min={min} max={max} step={step} value={value}
        aria-valuetext={`${value}${unit}`} onChange={(event) => onChange(Number(event.currentTarget.value))} />
    </div>
  );
}

export default function PreferencesPage() {
  const location = useLocation();
  const qc = useQueryClient();
  const [prefs, setPrefs] = useState(readPrefs);
  const sync = useUiPreferencesSync();
  const [appearanceFeedback, setAppearanceFeedback] = useState("");
  const [localError, setLocalError] = useState("");
  const [pwd, setPwd] = useState("");
  const [pwd2, setPwd2] = useState("");
  const [pwdErr, setPwdErr] = useState("");
  const [pwdOk, setPwdOk] = useState("");
  const [pwdBusy, setPwdBusy] = useState(false);

  const pendingPassword = useRef(false);
  const setupQ = useConsoleSetupStatus();
  const setupKnown = setupQ.isSuccess && isKnownSetupStatus(setupQ.data);
  const checkingSetup = setupQ.isFetching || setupQ.isPending;
  const canSavePassword = setupKnown && !checkingSetup && !pwdBusy;
  const healthQ = useQuery({ queryKey: ["health"], queryFn: () => fetchHealth() });
  const devMode = healthQ.data?.console?.pallas_webui_dev_mode;
  const appearanceChanged = Object.entries(APPEARANCE_DEFAULTS).some(
    ([key, value]) => prefs[key as keyof typeof APPEARANCE_DEFAULTS] !== value,
  );

  useEffect(() => subscribePrefs(() => setPrefs(readPrefs())), []);

  useEffect(() => {
    if (location.hash !== "#console-password") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scrollShellMainToElement(document.getElementById("console-password"), { smooth: !reduced });
  }, [location.hash]);

  function patchPrefs(patch: Partial<PrefsSlice>): boolean {
    const expected = writePrefs(patch);
    const next = readPrefs();
    const saved = (Object.keys(patch) as Array<keyof PrefsSlice>).every((key) => expected[key] === next[key]);
    setPrefs(next);
    setAppearanceFeedback("");
    setLocalError(saved ? "" : "偏好更新失败，请重试");
    return saved;
  }

  function onWebuiDevModeUpdated(active: boolean) {
    qc.setQueryData(["health"], (prev: Awaited<ReturnType<typeof fetchHealth>> | undefined) =>
      prev ? { ...prev, console: { ...prev.console, pallas_webui_dev_mode: active } } : prev,
    );
  }

  async function submitPassword() {
    if (!canSavePassword || pendingPassword.current) return;
    setPwdErr("");
    setPwdOk("");
    if (pwd.trim().length < 6) {
      setPwdErr("新密钥至少 6 个字符，首尾空格不计");
      return;
    }
    if (pwd !== pwd2) {
      setPwdErr("两次输入的密钥不一致");
      return;
    }
    pendingPassword.current = true;
    setPwdBusy(true);
    try {
      const response = await changeConsoleLogin(pwd);
      setPwd("");
      setPwd2("");
      setPwdOk(response.message || "控制台密钥已更新");
      await setupQ.refetch();
    } catch (error) {
      setPwdErr(axiosErrorDetail(error) || "无法更新密钥，请重试");
    } finally {
      pendingPassword.current = false;
      setPwdBusy(false);
    }
  }

  return (
    <div className="console-hub-page prefs-page page-viewport">
      <PageMasthead title="偏好与密钥" description="控制台偏好与密钥" />

      <div className="page-viewport__body">
      {setupKnown && setupQ.data?.requires_setup ? (
        <div className="alert alert--warn">
          {setupQ.data.default_password_active ? "默认密钥仍有效，请完成首次设置" : "请先完成控制台首次设置"}
          <Link to="/setup" className="prefs-page__setup-link">打开首次设置</Link>
        </div>
      ) : null}

      <section className="prefs-page__section" aria-labelledby="prefs-browser-heading">
        <div className="prefs-page__scope">
          <h2 id="prefs-browser-heading">控制台偏好</h2>
          <p>{sync.mode === "legacy" ? "当前 Bot 版本不支持同步，仅此浏览器生效" : "同一 Bot 所有客户端共享外观与偏好"}</p>
        </div>
        {sync.mode !== "legacy" && (sync.mode === "checking" || sync.busy) ? <p className="muted" role="status">正在同步偏好…</p> : null}
        {sync.mode === "server" && !sync.busy && !sync.error && !sync.imageError && !sync.notice ? <p className="muted" role="status">已与服务器同步</p> : null}
        {sync.error || sync.imageError ? <div className="alert alert--err" role="alert">{sync.error || sync.imageError} <Button size="sm" variant="outline" onClick={retryUiPreferences}>重试</Button></div> : null}
        {sync.notice ? <p className="alert alert--warn" role="status">{sync.notice}</p> : null}
        {localError ? <p className="alert alert--err" role="alert">{localError}</p> : null}
        <div className="prefs-page__grid">
          <PrefsSettingCard title="外观" wide headerAction={
            <Button type="button" size="sm" variant="outline" icon={RotateCcw} aria-disabled={!appearanceChanged}
              onClick={() => { if (appearanceChanged && patchPrefs(APPEARANCE_DEFAULTS)) setAppearanceFeedback(sync.mode === "legacy" ? "已恢复默认外观" : "已应用默认外观"); }}>
              恢复默认外观
            </Button>
          }>
            <div className="prefs-appearance">
              <div className="prefs-appearance__controls">
                <PrefsChoice label="主题" options={[["light", "浅色"], ["dark", "深色"], ["system", "跟随系统"]] as const}
                  value={prefs.theme} onChange={(theme) => patchPrefs({ theme })} />
                <div className="prefs-appearance__compact-row">
                  <PrefsChoice label="配色" options={[["shadcn", "黑白"], ["gs", "彩色"]] as const}
                    value={prefs.uiPreset} onChange={(uiPreset) => patchPrefs({ uiPreset })} />
                  <PrefsChoice label="面板风格" options={[["solid", "纯色"], ["glass", "毛玻璃"]] as const}
                    value={prefs.surfaceStyle} onChange={(surfaceStyle) => patchPrefs({ surfaceStyle })} />
                </div>
                <fieldset className="prefs-appearance__field">
                  <legend className="prefs-appearance__label">强调色</legend>
                  <p className="muted prefs-appearance__hint">
                    {prefs.uiPreset === "shadcn" ? "会保留所选颜色，切换到彩色后生效" : "用于主要按钮、链接和选中状态"}
                  </p>
                  <div className="prefs-accent-row">
                    {ACCENT_PRESET_OPTIONS.map((opt) => (
                      <button key={opt.id} type="button"
                        className={cn("prefs-accent-swatch", prefs.accentPreset === opt.id && "prefs-accent-swatch--on")}
                        aria-label={opt.label} aria-pressed={prefs.accentPreset === opt.id}
                        onClick={() => { if (prefs.accentPreset !== opt.id) patchPrefs({ accentPreset: opt.id }); }}>
                        <span className="prefs-accent-swatch__dot" style={{ background: opt.swatch }} aria-hidden />
                        <span className="prefs-accent-swatch__label">{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>
                <PrefsFontStatus />
              </div>
              <div className="prefs-appearance__controls prefs-appearance__side">
                <div className="prefs-appearance__field">
                  <div className="prefs-appearance__label">外观方案</div>
                  <div className="prefs-scheme-grid" role="group" aria-label="外观方案">
                    {Object.entries(APPEARANCE_SCHEMES).map(([key, scheme]) => {
                      const selected = activeAppearanceScheme(prefs) === key;
                      return (
                        <button key={key} type="button" aria-pressed={selected} aria-label={scheme.label}
                          aria-describedby={`prefs-scheme-${key}-description`}
                          className="prefs-scheme-card"
                          onClick={() => { if (!selected) patchPrefs(scheme.prefs); }}>
                          <span className={`prefs-scheme-preview prefs-scheme-preview--${key}`} aria-hidden>
                            <span className="prefs-scheme-preview__nav"><i /><i /><i /></span>
                            <span className="prefs-scheme-preview__body"><i /><i /><i /></span>
                          </span>
                          <span className="prefs-scheme-card__label">{scheme.label}</span>
                          <span id={`prefs-scheme-${key}-description`} className="prefs-scheme-card__description">{scheme.description}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="muted prefs-appearance__hint">只切换主题、面板风格与侧栏，不改动背景或其他偏好</p>
                </div>
                <PrefsAppearancePreview glass={prefs.surfaceStyle === "glass"} />
                <PrefsChoice label="组件动效" options={[["off", "关闭"], ["gentle", "轻柔"], ["standard", "标准"]] as const}
                  value={prefs.motionPreference} onChange={(motionPreference) => patchPrefs({ motionPreference })} />
                <p className="muted prefs-appearance__hint">系统减少动态效果开启时，始终关闭动效</p>
              </div>
            </div>
            <details className="prefs-appearance__advanced">
              <summary><ChevronDown size={15} aria-hidden /> 圆角、阴影与玻璃细节</summary>
              <div className="prefs-appearance__sliders">
                <div>
                  <PrefsChoice label="圆角预设" options={[["tight", "紧凑"], ["default", "默认"], ["round", "更圆"]] as const}
                    value={prefs.radius} allowReselect onChange={(radius) => patchPrefs({ radius })} />
                  <PrefsRange id="prefs-control-radius" label="控件圆角" value={prefs.controlRadius} min={4} max={20} unit="px"
                    onChange={(controlRadius) => patchPrefs({ controlRadius })} />
                </div>
                <PrefsRange id="prefs-shadow-intensity" label="卡片阴影（0% 为关闭）" value={Math.round(prefs.shadowIntensity * 100)} min={0} max={180} step={5} unit="%"
                  onChange={(value) => patchPrefs({ shadowIntensity: value / 100 })} />
                {prefs.surfaceStyle === "glass" ? <>
                  <PrefsRange id="prefs-glass-blur" label="背景模糊" value={prefs.glassBlur} min={8} max={40} unit="px"
                    onChange={(glassBlur) => patchPrefs({ glassBlur })} />
                  <PrefsRange id="prefs-card-opacity" label="面板不透明度" value={Math.round(prefs.cardGlassOpacity * 100)} min={8} max={88} unit="%"
                    onChange={(value) => patchPrefs({ cardGlassOpacity: value / 100 })} />
                </> : null}
              </div>
            </details>
            <p className={cn("prefs-appearance__feedback", !appearanceFeedback && "sr-only")} role="status">{appearanceFeedback}</p>
          </PrefsSettingCard>

          <WallpaperSettings />

          <PrefsSettingCard title="布局与导航" wide headerAction={
            <Button type="button" variant="outline" icon={RotateCcw} size="sm"
              onClick={() => patchPrefs({ sidebarLayout: PREFS_DEFAULTS.sidebarLayout, sidebarWidth: PREFS_DEFAULTS.sidebarWidth,
                workspaceSwitchMode: PREFS_DEFAULTS.workspaceSwitchMode, sidebarCollapsed: PREFS_DEFAULTS.sidebarCollapsed,
                density: PREFS_DEFAULTS.density })}>
              恢复默认
            </Button>
          }>
            <div className="prefs-layout-options">
              <PrefsChoice label="桌面侧栏" options={[["docked", "贴边"], ["floating", "悬浮"], ["line", "简线"]] as const}
                value={prefs.sidebarLayout} onChange={(sidebarLayout) => patchPrefs({ sidebarLayout })} />
              <PrefsChoice label="侧栏宽度" options={[["compact", "紧凑"], ["default", "默认"], ["wide", "加宽"]] as const}
                value={prefs.sidebarWidth} onChange={(sidebarWidth) => patchPrefs({ sidebarWidth })} />
              <PrefsChoice label="桌面工作区切换" options={[["tabs", "标签"], ["dropdown", "下拉"], ["bottom", "底部按钮"]] as const}
                value={prefs.workspaceSwitchMode} onChange={(workspaceSwitchMode) => patchPrefs({ workspaceSwitchMode })} />
            </div>
            <p className="muted prefs-appearance__hint">手机保留抽屉式导航</p>
            <div className="prefs-appearance__label prefs-layout-usage-label">使用偏好</div>
            <div className="prefs-layout-switches">
              <div className="prefs-switch-row">
                <label className="prefs-switch-row__label" htmlFor="prefs-density">紧凑布局</label>
                <Switch id="prefs-density" checked={prefs.density === "compact"}
                  onCheckedChange={(on) => patchPrefs({ density: on ? "compact" : "comfortable" })} />
              </div>
              <div className="prefs-switch-row">
                <label className="prefs-switch-row__label" htmlFor="prefs-sidebar">收起桌面侧栏</label>
                <Switch id="prefs-sidebar" checked={prefs.sidebarCollapsed}
                  onCheckedChange={(sidebarCollapsed) => patchPrefs({ sidebarCollapsed })} />
              </div>
              <div className="prefs-switch-row">
                <label className="prefs-switch-row__label" htmlFor="prefs-update-changelog">更新后显示更新日志</label>
                <Switch id="prefs-update-changelog" checked={prefs.showUpdateChangelog}
                  onCheckedChange={(showUpdateChangelog) => patchPrefs({ showUpdateChangelog })} />
              </div>
            </div>
          </PrefsSettingCard>
        </div>
      </section>

      <section className="prefs-page__section" aria-labelledby="prefs-access-heading">
        <div className="prefs-page__scope">
          <h2 id="prefs-access-heading">控制台访问</h2>
          <p>这里的修改会影响所有使用此控制台的人</p>
        </div>
        <div className="prefs-page__grid prefs-page__grid--access">
          <PrefsSettingCard cardId="console-password" title="控制台密钥" lead="至少 6 个字符">
            {checkingSetup ? <p className="muted" role="status">正在检查首次设置状态…</p> : !setupKnown ? (
              <div className="alert alert--err" role="alert">
                <p>{setupCheckError(setupQ.error)}</p>
                <Button type="button" size="sm" variant="outline" onClick={() => void setupQ.refetch()}>重新检查</Button>
              </div>
            ) : null}
            <form className="prefs-password-form" onSubmit={(event) => { event.preventDefault(); void submitPassword(); }}>
              <div className="prefs-form-field">
                <label htmlFor="prefs-password" className="prefs-form-field__label">新密钥</label>
                <input id="prefs-password" className="inp" type="password" autoComplete="new-password"
                  disabled={!canSavePassword} value={pwd} onChange={(event) => setPwd(event.target.value)} />
              </div>
              <div className="prefs-form-field">
                <label htmlFor="prefs-password-confirm" className="prefs-form-field__label">确认密钥</label>
                <input id="prefs-password-confirm" className="inp" type="password" autoComplete="new-password"
                  disabled={!canSavePassword} value={pwd2} onChange={(event) => setPwd2(event.target.value)} />
              </div>
              {pwdErr ? <p className="alert alert--err" role="alert">{pwdErr}</p> : null}
              {pwdOk ? <p className="alert alert--ok" role="status">{pwdOk}</p> : null}
              <Button type="submit" disabled={!canSavePassword}>{pwdBusy ? "正在保存…" : "保存密钥"}</Button>
            </form>
          </PrefsSettingCard>

          <PrefsSettingCard title="开发模式" lead="仅限可信环境，开启后跳过登录鉴权">
            {typeof devMode === "boolean" ? (
              <ConsoleDevModePanel active={devMode} showBanner={false} prefsRow onUpdated={onWebuiDevModeUpdated} />
            ) : (
              <p className="muted" role="status">
                {healthQ.isError || healthQ.isSuccess ? "无法确认开发模式状态，刷新后重试" : "正在读取开发模式状态…"}
              </p>
            )}
          </PrefsSettingCard>
        </div>
      </section>
      </div>
    </div>
  );
}
