import { useDraftProtection } from "@/components/DraftProtection";
import { useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { changeConsoleLogin } from "@/api/fullConsole";
import { axiosErrorDetail } from "@/api/http";
import PageMasthead from "@/components/PageMasthead";
import { Button } from "@/components/ui/button";
import PasswordInput from "@/components/ui/password-input";
import { pushConsoleToast } from "@/utils/consoleToast";
import { isKnownSetupStatus, setupCheckError, useConsoleSetupStatus } from "@/hooks/useConsoleSetupStatus";
import "@/styles/setup-wizard-page.css";
import { RefreshCw } from "lucide-react";
import { safeInternalRedirect } from "@/utils/safeInternalRedirect";

export default function SetupWizardPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [pwdErr, setPwdErr] = useState("");
  const [savedNeedsCheck, setSavedNeedsCheck] = useState(false);
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  useDraftProtection(Boolean(p1 || p2));
  const [pwdBusy, setPwdBusy] = useState(false);

  const pending = useRef(false);
  const setupQ = useConsoleSetupStatus();

  const redirectTarget = useMemo(() => {
    return safeInternalRedirect(searchParams.get("redirect"), window.location.origin);
  }, [searchParams]);

  const redirectTargetLabel = useMemo(() => {
    if (redirectTarget === "/") return "仪表盘";
    if (redirectTarget === "/instances") return "实例与连接";
    if (redirectTarget.startsWith("/plugin")) return "插件";
    if (redirectTarget.startsWith("/ai")) return "AI 相关页";
    return redirectTarget;
  }, [redirectTarget]);

  const known = setupQ.isSuccess && isKnownSetupStatus(setupQ.data);
  const checking = setupQ.isFetching || setupQ.isPending;
  const setupCompleted = known && !setupQ.data?.requires_setup && !setupQ.data?.default_password_active;
  const requiresSetup = known && Boolean(setupQ.data?.requires_setup);
  const canEnter = setupCompleted && !checking && !pwdBusy;
  const canSave = known && !checking && !pwdBusy;

  async function recheckSetup() {
    const result = await setupQ.refetch();
    if (result.isSuccess && isKnownSetupStatus(result.data)) setSavedNeedsCheck(false);
  }

  async function submitPassword() {
    if (!canSave || pending.current) return;
    setPwdErr("");
    if (p1.trim().length < 6) {
      setPwdErr("新密钥至少 6 个字符，首尾空格不计");
      return;
    }
    if (p1 !== p2) {
      setPwdErr("两次输入不一致");
      return;
    }
    pending.current = true;
    setSavedNeedsCheck(false);
    setPwdBusy(true);
    try {
      await changeConsoleLogin(p1);
      setSavedNeedsCheck(true);
      pushConsoleToast("控制台密钥已更新");
      setP1("");
      setP2("");
      await recheckSetup();
    } catch (e) {
      setPwdErr(axiosErrorDetail(e) || "无法更新密钥，请重试");
      pushConsoleToast("密钥保存失败，请检查首次设置", "err");
    } finally {
      pending.current = false;
      setPwdBusy(false);
    }
  }

  return (
    <div className="console-hub-page setup-wizard-page page-viewport">
      <PageMasthead
        title="首次设置"
        description="更换默认密钥，连接账号并安装插件"
        actions={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            icon={RefreshCw}
            iconMotion="spin"
            iconBusy={setupQ.isFetching}
            disabled={setupQ.isFetching}
            onClick={() => void recheckSetup()}
          >
            {setupQ.isFetching ? "检查中…" : "重新检查"}
          </Button>
        }
      />

      <div className="page-viewport__body">
        {checking && !known ? (
          <div className="alert alert--info" role="status">正在检查首次设置状态…</div>
        ) : !known ? (
          <div className="alert alert--err" role="alert">{savedNeedsCheck ? "密钥已保存；" : ""}{setupCheckError(setupQ.error)}</div>
        ) : requiresSetup ? (
          <div className="alert alert--warn">
            完成首次设置后才能访问其他页面
            {setupQ.data?.default_password_active ? <span> 默认密钥仍有效，请先更换</span> : null}
          </div>
        ) : setupCompleted ? (
          <div className="alert alert--ok">首次设置已完成，可以继续使用控制台</div>
        ) : null}

        <section className="setup-wizard-page__grid">
          <div className="panel setup-wizard-page__card">
            <div className="setup-wizard-page__card-head">
              <div>
                <h3 className="setup-wizard-page__title">步骤 1 · 更换控制台密钥</h3>
                <p className="muted setup-wizard-page__lead">新密钥至少 6 个字符；保存后会自动检查是否已完成设置</p>
              </div>
              <span className={`setup-wizard-page__pill${setupCompleted ? " is-done" : requiresSetup ? " is-warn" : ""}`}>
                {!known ? "未确认" : setupCompleted ? "已完成" : "待处理"}
              </span>
            </div>
            <form className="setup-wizard-page__form" onChange={() => { setPwdErr(""); }}
              onSubmit={(event) => { event.preventDefault(); void submitPassword(); }}>
              {pwdErr ? <div className="alert alert--err" role="alert">{pwdErr}</div> : null}
              <div className="setup-wizard-page__field">
                <label htmlFor="setup-new-key" className="setup-wizard-page__label">新密钥</label>
                <PasswordInput id="setup-new-key" name="new-password" fieldLabel="新密钥" maxLength={256} autoComplete="new-password" disabled={!canSave} value={p1} onChange={(e) => setP1(e.target.value)} />
              </div>
              <div className="setup-wizard-page__field">
                <label htmlFor="setup-confirm-key" className="setup-wizard-page__label">确认密钥</label>
                <PasswordInput id="setup-confirm-key" name="confirm-password" fieldLabel="确认密钥" maxLength={256} autoComplete="new-password" disabled={!canSave} value={p2} onChange={(e) => setP2(e.target.value)} />
              </div>
              <div className="setup-wizard-page__actions">
                <Button type="submit" disabled={!canSave}>
                  {pwdBusy ? "正在保存…" : "保存密钥"}
                </Button>
                {known ? <Button asChild variant="outline"><Link to="/preferences#console-password">打开密钥设置</Link></Button> : null}
              </div>
            </form>
          </div>

          <div className="panel setup-wizard-page__card">
            <div className="setup-wizard-page__card-head">
              <div>
                <h3 className="setup-wizard-page__title">步骤 2 · 接入 OneBot</h3>
                <p className="muted setup-wizard-page__lead">请自行准备并配置 OneBot 协议端，按其说明连接到 Bot，并自行遵守上游许可及适用规则</p>
              </div>
              <span className="setup-wizard-page__pill">推荐</span>
            </div>
            <div className="setup-wizard-page__action-stack">
              {canEnter ? (
                <Link to="/instances" className="btn btn--primary btn--block">
                  查看实例与连接
                </Link>
              ) : (
                <button type="button" className="btn btn--primary btn--block" disabled>
                  {known ? "更换密钥后可查看实例" : "检查状态后可查看实例"}
                </button>
              )}
            </div>
          </div>

          <div className="panel setup-wizard-page__card">
            <div className="setup-wizard-page__card-head">
              <div>
                <h3 className="setup-wizard-page__title">步骤 3 · 扩展与插件</h3>
                <p className="muted setup-wizard-page__lead">按需安装官方扩展；语料复读与群玩法不依赖 AI 服务</p>
              </div>
              <span className="setup-wizard-page__pill">推荐</span>
            </div>
            <div className="setup-wizard-page__action-stack">
              {canEnter ? (
                <>
                  <Link to="/plugin-store" className="btn btn--primary btn--block">
                    打开插件商店
                  </Link>
                  <Link to="/plugins" className="btn btn--block">
                    查看插件列表
                  </Link>
                </>
              ) : (
                <>
                  <button type="button" className="btn" disabled>
                    {known ? "更换密钥后可安装扩展" : "检查状态后可安装扩展"}
                  </button>
                  <button type="button" className="btn" disabled>
                    {known ? "更换密钥后可查看插件" : "检查状态后可查看插件"}
                  </button>
                </>
              )}
            </div>
          </div>
        </section>

        <div className="panel setup-wizard-page__card">
          <div className="setup-wizard-page__card-head">
            <div>
              <h3 className="setup-wizard-page__title">继续使用控制台</h3>
              <p className="muted setup-wizard-page__lead">设置完成后，可返回刚才尝试打开的页面</p>
            </div>
          </div>
          <div className="setup-wizard-page__actions">
            <button type="button" className="btn btn--primary" disabled={!canEnter} onClick={() => navigate(redirectTarget)}>
              继续到 {redirectTargetLabel}
            </button>
            {canEnter ? <Link to="/" className="btn">回到仪表盘</Link> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
