import { queryKeys } from "@/api/queryKeys";
import { useDraftProtection } from "@/components/DraftProtection";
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
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { pushConsoleToast } from "@/utils/consoleToast";
import { Switch } from "@/components/ui/switch";
import { ACCENT_PRESET_OPTIONS } from "@/config/accentPresets";
import { cn } from "@/lib/utils";
import { useUiPreferencesSync } from "@/hooks/useUiPreferencesSync";
import { retryUiPreferences } from "@/theme/uiPreferencesSync";
import { scrollShellMainToElement } from "@/utils/preserveShellScroll";
import { applyShellTheme, PREFS_DEFAULTS, readMobileDockStyle, readPrefs, subscribeMobileDockStyle, subscribePrefs, writeMobileDockStyle, writePrefs, type MobileDockStyle, type PrefsSlice } from "@/theme/applyShellTheme";
import { normalizeCustomAccent } from "@/theme/customAccent";
import { APPEARANCE_SCHEMES, activeAppearanceScheme } from "@/theme/appearanceSchemes";
import { readLiquidRefraction, subscribeLiquidRefraction, supportsBackdropSvgRefraction, writeLiquidRefraction } from "@/theme/liquidRefraction";

const APPEARANCE_DEFAULTS = {
  theme: PREFS_DEFAULTS.theme,
  uiPreset: PREFS_DEFAULTS.uiPreset,
  accentPreset: PREFS_DEFAULTS.accentPreset,
  customAccent: PREFS_DEFAULTS.customAccent,
  fontMode: PREFS_DEFAULTS.fontMode,
  customFontFamily: PREFS_DEFAULTS.customFontFamily,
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

function PreferenceSyncBadge({ sync }: { sync: ReturnType<typeof useUiPreferencesSync> }) {
  const scope = "同一 Bot 的客户端共享偏好";
  const issue = sync.error || sync.imageError;
  const status: { label: string; variant: BadgeProps["variant"]; detail: string } = issue
    ? { label: "同步失败", variant: "danger", detail: issue }
    : sync.mode === "legacy"
      ? { label: "仅本机", variant: "secondary", detail: "旧版 Bot 不支持同步，仅此浏览器生效" }
      : sync.mode === "checking"
        ? { label: "连接中", variant: "pending", detail: scope }
        : sync.busy
          ? { label: "同步中", variant: "pending", detail: scope }
          : sync.notice
            ? { label: "同步冲突", variant: "warn", detail: sync.notice }
            : sync.mode === "server"
              ? { label: "已同步", variant: "success", detail: scope }
              : { label: "未同步", variant: "muted", detail: scope };
  return <Badge size="compact" variant={status.variant}
    role="status" title={status.detail} aria-label={`${status.label}：${status.detail}`}>{status.label}</Badge>;
}

export default function PreferencesPage() {
  const location = useLocation();
  const qc = useQueryClient();
  const [prefs, setPrefs] = useState(readPrefs);
  const sync = useUiPreferencesSync();
  const customEnabled = sync.mode === "legacy" || (sync.mode === "server" && sync.customAccentSupported);
  const fontEnabled = sync.mode === "legacy" || (sync.mode === "server" && sync.fontPreferencesSupported);
  const legacyRanges = sync.mode === "server" && !sync.customAccentSupported;
  const [customDraft, setCustomDraft] = useState(prefs.customAccent);
  useEffect(() => setCustomDraft(prefs.customAccent), [prefs.customAccent]);
  const normalizedDraft = normalizeCustomAccent(customDraft);
  const [appearanceFeedback, setAppearanceFeedback] = useState("");
  const [pwd, setPwd] = useState("");
  const [pwd2, setPwd2] = useState("");
  useDraftProtection(Boolean(pwd || pwd2) || normalizedDraft !== prefs.customAccent);
  const [pwdErr, setPwdErr] = useState("");
  const [pwdBusy, setPwdBusy] = useState(false);

  const pendingPassword = useRef(false);
  const setupQ = useConsoleSetupStatus();
  const setupKnown = setupQ.isSuccess && isKnownSetupStatus(setupQ.data);
  const checkingSetup = setupQ.isFetching || setupQ.isPending;
  const canSavePassword = setupKnown && !checkingSetup && !pwdBusy;
  const healthQ = useQuery({ queryKey: queryKeys.health, queryFn: () => fetchHealth() });
  const devMode = healthQ.data?.console?.pallas_webui_dev_mode;
  const appearanceChanged = Object.entries(APPEARANCE_DEFAULTS).some(
    ([key, value]) => prefs[key as keyof typeof APPEARANCE_DEFAULTS] !== value,
  );

  const [mobileDockStyle, setMobileDockStyle] = useState(readMobileDockStyle);
  const [liquidRefraction, setLiquidRefraction] = useState(() => readLiquidRefraction());
  const refractionSupported = supportsBackdropSvgRefraction();

  useEffect(() => subscribePrefs(() => setPrefs(readPrefs())), []);
  useEffect(() => subscribeMobileDockStyle(() => setMobileDockStyle(readMobileDockStyle())), []);
  useEffect(() => subscribeLiquidRefraction(() => setLiquidRefraction(readLiquidRefraction())), []);

  function changeMobileDock(style: MobileDockStyle) {
    if (!writeMobileDockStyle(style)) pushConsoleToast("底栏偏好保存失败，请重试", "err");
    setMobileDockStyle(readMobileDockStyle());
  }

  function jumpTo(id: string) {
    const target = document.getElementById(id);
    target?.focus({ preventScroll: true });
    scrollShellMainToElement(target, { smooth: true });
  }

  useEffect(() => {
    if (location.hash === "#console-password") jumpTo("console-password");
  }, [location.hash]);

  function patchPrefs(patch: Partial<PrefsSlice>): boolean {
    const expected = writePrefs(patch);
    const next = readPrefs();
    const saved = (Object.keys(patch) as Array<keyof PrefsSlice>).every((key) => expected[key] === next[key]);
    setPrefs(next);
    setAppearanceFeedback("");
    if (!saved) pushConsoleToast("偏好更新失败，请重试", "err");
    return saved;
  }

  function onWebuiDevModeUpdated(active: boolean) {
    qc.setQueryData(queryKeys.health, (prev: Awaited<ReturnType<typeof fetchHealth>> | undefined) =>
      prev ? { ...prev, console: { ...prev.console, pallas_webui_dev_mode: active } } : prev,
    );
  }

  async function submitPassword() {
    if (!canSavePassword || pendingPassword.current) return;
    setPwdErr("");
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
      await changeConsoleLogin(pwd);
      setPwd("");
      setPwd2("");
      pushConsoleToast("控制台密钥已更新");
      await setupQ.refetch();
    } catch (error) {
      setPwdErr(axiosErrorDetail(error) || "无法更新密钥，请重试");
      pushConsoleToast("密钥保存失败，请检查密钥设置", "err");
    } finally {
      pendingPassword.current = false;
      setPwdBusy(false);
    }
  }

  return (
    <div className="console-hub-page prefs-page page-viewport">
      <PageMasthead title="偏好与密钥" />

      <div className="page-viewport__body">
      {setupKnown && setupQ.data?.requires_setup ? (
        <div className="alert alert--warn">
          {setupQ.data.default_password_active ? "默认密钥仍有效，请完成首次设置" : "请先完成控制台首次设置"}
          <Link to="/setup" className="prefs-page__setup-link">打开首次设置</Link>
        </div>
      ) : null}

      <div className="prefs-page__grid">
          <PrefsSettingCard title="外观" wide cardId="console-appearance" headerAction={<>
            <PreferenceSyncBadge sync={sync} />
            <Button type="button" size="sm" variant="outline" icon={RotateCcw} aria-label="恢复默认外观" aria-disabled={!appearanceChanged}
              onClick={() => { if (appearanceChanged && patchPrefs(Object.fromEntries(Object.entries(APPEARANCE_DEFAULTS).filter(([key]) =>
                (customEnabled || key !== "customAccent") && (fontEnabled || (key !== "fontMode" && key !== "customFontFamily")))))) setAppearanceFeedback(sync.mode === "legacy" ? "已恢复默认外观" : "已应用默认外观"); }}>
              恢复默认
            </Button>
          </>}>
            {sync.error || sync.imageError ? (
              <div className="prefs-sync-retry">
                <Button type="button" size="sm" variant="outline" title={sync.error || sync.imageError} disabled={sync.busy} onClick={retryUiPreferences}>重试同步</Button>
              </div>
            ) : sync.notice ? <p className="muted prefs-sync-notice">冲突项未覆盖，请重新调整</p> : null}
            <div className="prefs-appearance">
              <div className="prefs-appearance__controls">
                <PrefsChoice label="主题" options={[["light", "浅色"], ["dark", "深色"], ["system", "跟随系统"]] as const}
                  value={prefs.theme} onChange={(theme) => patchPrefs({ theme })} />
                <PrefsChoice label="配色" options={[["shadcn", "黑白"], ["gs", "彩色"]] as const}
                  value={prefs.uiPreset} onChange={(uiPreset) => patchPrefs({ uiPreset })} />
                <PrefsChoice label="界面风格" options={[["solid", "纯色"], ["glass", "毛玻璃"], ["liquid", "局部液态"]] as const}
                  value={prefs.surfaceStyle} onChange={(surfaceStyle) => patchPrefs({ surfaceStyle })} />
                {prefs.surfaceStyle === "liquid" && <p className="muted prefs-appearance__hint">纯色页面 · 开关与分段滑块</p>}
                <fieldset className="prefs-appearance__field">
                  <legend className="prefs-appearance__label">强调色</legend>
                  <p className="muted prefs-appearance__hint">
                    {prefs.uiPreset === "shadcn" ? "彩色模式生效，所选颜色会保留" : "用于主要按钮、链接和选中状态"}
                  </p>
                  <div className="prefs-accent-row">
                    {ACCENT_PRESET_OPTIONS.map((opt) => (
                      <button key={opt.id} type="button"
                        className={cn("prefs-accent-swatch", prefs.accentPreset === opt.id && "prefs-accent-swatch--on")}
                        aria-label={opt.label} aria-pressed={prefs.accentPreset === opt.id}
                        onClick={() => { if (prefs.accentPreset !== opt.id) patchPrefs(customEnabled ? { accentPreset: opt.id, customAccent: prefs.customAccent } : { accentPreset: opt.id }); }}>
                        <span className="prefs-accent-swatch__dot" style={{ background: opt.swatch }} aria-hidden />
                        <span className="prefs-accent-swatch__label">{opt.label}</span>
                      </button>
                    ))}
                    <button type="button" className={cn("prefs-accent-swatch", prefs.accentPreset === "custom" && "prefs-accent-swatch--on")}
                      disabled={!customEnabled} aria-label="自定义强调色" aria-pressed={prefs.accentPreset === "custom"}
                      onClick={() => patchPrefs({ accentPreset: "custom", customAccent: prefs.customAccent })}>
                      <span className="prefs-accent-swatch__dot" style={{ background: prefs.customAccent }} aria-hidden />
                      <span className="prefs-accent-swatch__label">自定义</span>
                    </button>
                  </div>
                  {prefs.accentPreset === "custom" && customEnabled ? (
                    <form className="prefs-custom-accent" onSubmit={(event) => {
                      event.preventDefault();
                      if (normalizedDraft) patchPrefs({ accentPreset: "custom", customAccent: normalizedDraft });
                    }}>
                      <input type="color" aria-label="选择强调色" className="inp" value={prefs.customAccent}
                        onChange={(event) => { const value = normalizeCustomAccent(event.currentTarget.value); if (value) patchPrefs({ accentPreset: "custom", customAccent: value }); }} />
                      <input type="text" name="custom-accent-hex" autoComplete="off" className="inp" aria-label="HEX 颜色" maxLength={7} spellCheck={false} autoCapitalize="off" value={customDraft}
                        aria-invalid={!normalizedDraft} onChange={(event) => setCustomDraft(event.currentTarget.value)} />
                      <Button type="submit" size="sm" variant="outline" disabled={!normalizedDraft || normalizedDraft === prefs.customAccent}>应用</Button>
                    </form>
                  ) : null}
                  {sync.mode === "server" && !sync.customAccentSupported ? <p className="muted prefs-appearance__hint">升级 Bot 后支持自定义强调色与完整调节范围</p> : null}
                </fieldset>
                <PrefsFontStatus mode={prefs.fontMode} family={prefs.customFontFamily} enabled={fontEnabled}
                  upgradeRequired={sync.mode === "server" && !sync.fontPreferencesSupported}
                  onChange={(fontMode, customFontFamily) => patchPrefs({ fontMode, customFontFamily })} />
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
                  <p className="muted prefs-appearance__hint">仅切换主题、面板与侧栏，不改动背景或其他偏好</p>
                </div>
                <PrefsAppearancePreview glass={prefs.surfaceStyle === "glass"} />
                <PrefsChoice label="组件动效" options={[["off", "关闭"], ["gentle", "轻柔"], ["standard", "标准"]] as const}
                  value={prefs.motionPreference} onChange={(motionPreference) => patchPrefs({ motionPreference })} />
                <p className="muted prefs-appearance__hint">跟随系统减少动态效果</p>
              </div>
            </div>
            <details className="prefs-appearance__advanced">
              <summary><ChevronDown size={15} aria-hidden /> 圆角、阴影与玻璃细节</summary>
              <div className="prefs-appearance__sliders">
                <div>
                  <PrefsChoice label="圆角预设" options={[["tight", "紧凑"], ["default", "默认"], ["round", "更圆"]] as const}
                    value={prefs.radius} allowReselect onChange={(radius) => patchPrefs({ radius })} />
                  <PrefsRange id="prefs-control-radius" label="控件圆角" value={prefs.controlRadius} min={legacyRanges ? 4 : 0} max={legacyRanges ? 20 : 24} unit="px"
                    onChange={(controlRadius) => patchPrefs({ controlRadius })} />
                </div>
                <PrefsRange id="prefs-shadow-intensity" label="卡片阴影（0% 为关闭）" value={Math.round(prefs.shadowIntensity * 100)} min={0} max={legacyRanges ? 180 : 250} step={5} unit="%"
                  onChange={(value) => patchPrefs({ shadowIntensity: value / 100 })} />
                {prefs.surfaceStyle === "glass" || mobileDockStyle === "liquid" ? <>
                  <PrefsRange id="prefs-glass-blur" label={prefs.surfaceStyle === "glass" ? "背景模糊" : "底栏模糊"} value={prefs.surfaceStyle === "glass" ? prefs.glassBlur : Math.min(26, prefs.glassBlur)} min={legacyRanges ? 8 : 0} max={prefs.surfaceStyle === "glass" ? legacyRanges ? 40 : 60 : 26} unit="px"
                    onChange={(glassBlur) => patchPrefs({ glassBlur })} />
                  {prefs.surfaceStyle === "glass" ? <>
                    <PrefsRange id="prefs-card-opacity" label="面板不透明度" value={Math.round(prefs.cardGlassOpacity * 100)} min={legacyRanges ? 8 : 0} max={legacyRanges ? 88 : 100} unit="%"
                      onChange={(value) => patchPrefs({ cardGlassOpacity: value / 100 })} />
                    <p className="muted prefs-appearance__hint">透明度过高可能影响文字清晰度</p>
                  </> : null}
                  {mobileDockStyle === "liquid" ? <>
                    <div className="prefs-switch-row">
                      <label className="prefs-switch-row__label" htmlFor="prefs-liquid-refraction">底栏光学折射（本机）</label>
                      <Switch id="prefs-liquid-refraction" checked={refractionSupported && liquidRefraction}
                        disabled={!refractionSupported}
                        onCheckedChange={(enabled) => {
                          writeLiquidRefraction(enabled);
                          applyShellTheme();
                        }} />
                    </div>
                    <p className="muted prefs-appearance__hint">
                      {refractionSupported ? "仅本机生效，开启后为底栏叠加 SVG 边缘折射" : "当前浏览器不支持 SVG 背景折射，使用镜面层"}
                    </p>
                  </> : null}
                </> : null}
              </div>
            </details>
            <p className={cn("prefs-appearance__feedback", !appearanceFeedback && "sr-only")} role="status">{appearanceFeedback}</p>
          </PrefsSettingCard>

          <WallpaperSettings />

          <PrefsSettingCard cardId="console-layout" title="布局与导航" wide headerAction={
            <Button type="button" variant="outline" icon={RotateCcw} size="sm" aria-label="恢复默认布局"
              onClick={() => {
                patchPrefs({ sidebarLayout: PREFS_DEFAULTS.sidebarLayout, sidebarWidth: PREFS_DEFAULTS.sidebarWidth,
                  workspaceSwitchMode: PREFS_DEFAULTS.workspaceSwitchMode, sidebarCollapsed: PREFS_DEFAULTS.sidebarCollapsed,
                  density: PREFS_DEFAULTS.density });
                changeMobileDock("liquid");
              }}>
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
              <PrefsChoice label="手机底栏（本机）" options={[["liquid", "悬浮液态"], ["flat", "贴边"]] as const}
                value={mobileDockStyle} onChange={changeMobileDock} />
            </div>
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

      <div className="prefs-page__grid prefs-page__grid--access">
          <PrefsSettingCard cardId="console-password" title="控制台密钥" lead="至少 6 个字符；修改影响所有客户端">
            {checkingSetup ? <p className="muted" role="status">正在检查首次设置状态…</p> : !setupKnown ? (
              <div className="alert alert--err" role="alert">
                <p>{setupCheckError(setupQ.error)}</p>
                <Button type="button" size="sm" variant="outline" onClick={() => void setupQ.refetch()}>重新检查</Button>
              </div>
            ) : null}
            <form className="prefs-password-form" onChange={() => { setPwdErr(""); }}
              onSubmit={(event) => { event.preventDefault(); void submitPassword(); }}>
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
              {(pwd || pwd2) && !pwdBusy && <span className="muted text-sm">密钥尚未保存</span>}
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
      </div>
    </div>
  );
}
