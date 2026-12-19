import { type FormEvent, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowLeft, KeyRound, LogIn, Monitor, Moon, Sun } from "lucide-react";
import { changeConsoleLoginFromSignIn, postConsoleAuthLogin, sanitizeConsoleNext } from "@/api/consoleAuth";
import { Button } from "@/components/ui/button";
import PasswordInput from "@/components/ui/password-input";
import { readPrefs, writePrefs, type ThemeMode } from "@/theme/applyShellTheme";
import { PALLAS_BOT_DOC } from "@/utils/pallasExternalLinks";
import "@/styles/login-page.css";

const PASSWORD_CHANGED = "登录密钥已更新，请使用新密钥重新登录";
const SESSION_EXPIRED = "登录已失效，请重新登录";
const THEMES: Array<{ value: ThemeMode; label: string; icon: typeof Sun }> = [
  { value: "light", label: "浅色", icon: Sun },
  { value: "dark", label: "深色", icon: Moon },
  { value: "system", label: "跟随系统", icon: Monitor },
];

function initialNotice(reason: string | null): string {
  if (reason === "password_changed") return PASSWORD_CHANGED;
  if (reason === "session_expired" || reason === "未登录或会话已失效，请重新登录" ||
      reason === "控制台登录已失效，请重新登录" ||
      reason === "控制台登录已失效或密钥不正确，请重新登录") return SESSION_EXPIRED;
  return "";
}

function brandAvatarSrc(): string {
  const base = ((import.meta.env.BASE_URL as string) || "/pallas/").replace(/\/$/, "");
  return `${base}/assets/brand-avatar.png`;
}

export default function LoginPage() {
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState<"login" | "change">("login");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const currentField = useRef<HTMLDivElement>(null);
  const focusOnChange = useRef(false);
  const [notice, setNotice] = useState(() => initialNotice(searchParams.get("reason")));
  const [error, setError] = useState("");
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => readPrefs().theme);
  const changing = mode === "change";

  useEffect(() => {
    if (focusOnChange.current) currentField.current?.querySelector("input")?.focus();
  }, [mode]);

  function showMode(next: "login" | "change", message = "") {
    focusOnChange.current = true;
    setMode(next);
    setPassword("");
    setNewPassword("");
    setConfirmation("");
    setError("");
    setNotice(message);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending.current) return;
    setNotice("");
    if (!password.trim()) {
      setError(changing ? "请输入当前密钥" : "请输入登录密钥");
      return;
    }
    if (changing) {
      if (newPassword.trim().length < 6) {
        setError("新密钥至少 6 个字符，首尾空格不计");
        return;
      }
      if (newPassword !== confirmation) {
        setError("两次输入的新密钥不一致");
        return;
      }
      if (newPassword === password) {
        setError("新密钥不能与当前密钥相同");
        return;
      }
    }
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (changing) {
        await changeConsoleLoginFromSignIn(password, newPassword);
        showMode("login", PASSWORD_CHANGED);
      } else {
        await postConsoleAuthLogin(password);
        window.location.assign(sanitizeConsoleNext(searchParams.get("next")));
        return;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "操作失败，请重试");
    }
    pending.current = false;
    setBusy(false);
  }

  return (
    <main className="login-page">
      <div className="login-page__theme" role="group" aria-label="主题">
        {THEMES.map(({ value, label, icon: Icon }) => (
          <Button key={value} type="button" size="icon" variant={themeMode === value ? "secondary" : "ghost"}
            aria-label={label} title={label} aria-pressed={themeMode === value}
            onClick={() => { if (themeMode !== value) setThemeMode(writePrefs({ theme: value }).theme); }}>
            <Icon aria-hidden />
          </Button>
        ))}
      </div>

      <section className="login-page__card panel" aria-labelledby="login-title">
        <header className="login-page__brand">
          <img src={brandAvatarSrc()} alt="" width={42} height={42} decoding="async" />
          <div><strong>Pallas-Bot</strong><span>控制台</span></div>
        </header>
        <div className="login-page__heading">
          <h1 id="login-title">{changing ? "更换登录密钥" : "登录控制台"}</h1>
          <p>{changing ? "验证当前密钥后即可更换；更换后，已登录的会话会失效" : "输入登录密钥以继续"}</p>
        </div>

        <form key={mode} className="login-page__form" onChange={() => setError("")} onSubmit={(e) => void onSubmit(e)}>
          <div className="login-page__field" ref={currentField}>
            <label htmlFor="console-sign-in-key">{changing ? "当前密钥" : "登录密钥"}</label>
            <PasswordInput id="console-sign-in-key" fieldLabel={changing ? "当前密钥" : "登录密钥"}
              name="password" autoComplete="current-password" maxLength={512}
              value={password} disabled={busy} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {changing ? <>
            <div className="login-page__field">
              <label htmlFor="console-new-key">新密钥</label>
              <PasswordInput id="console-new-key" fieldLabel="新密钥" name="new-password" autoComplete="new-password"
                value={newPassword} maxLength={256} disabled={busy} onChange={(e) => setNewPassword(e.target.value)}
                aria-describedby="console-new-key-hint" />
              <p id="console-new-key-hint">至少 6 个字符</p>
            </div>
            <div className="login-page__field">
              <label htmlFor="console-confirm-key">确认新密钥</label>
              <PasswordInput id="console-confirm-key" fieldLabel="确认新密钥" name="confirm-password" autoComplete="new-password"
                value={confirmation} maxLength={256} disabled={busy} onChange={(e) => setConfirmation(e.target.value)} />
            </div>
          </> : null}
          {error ? <p className="alert alert--err m-0" role="alert">{error}</p> : null}
          {notice ? <p className="alert alert--info m-0" role="status">{notice}</p> : null}
          <Button type="submit" className="min-h-11 w-full font-semibold" icon={changing ? KeyRound : LogIn}
            iconBusy={busy} disabled={busy}>
            {changing ? (busy ? "正在验证并更换…" : "更换密钥") : (busy ? "正在登录…" : "登录")}
          </Button>
        </form>

        <footer className="login-page__links">
          <Button type="button" variant="ghost" icon={changing ? ArrowLeft : KeyRound} disabled={busy}
            onClick={() => showMode(changing ? "login" : "change")}>
            {changing ? "返回登录" : "更换登录密钥"}
          </Button>
          <a href={PALLAS_BOT_DOC.faqConsolePassword} target="_blank" rel="noopener noreferrer">忘记密钥？</a>
        </footer>
      </section>
    </main>
  );
}
