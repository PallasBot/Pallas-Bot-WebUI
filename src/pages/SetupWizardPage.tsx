import { useDraftProtection } from "@/components/DraftProtection";
import { useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { changeConsoleLogin } from "@/api/fullConsole";
import { axiosErrorDetail } from "@/api/http";
import PageMasthead from "@/components/PageMasthead";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import PasswordInput from "@/components/ui/password-input";
import { pushConsoleToast } from "@/utils/consoleToast";
import { isKnownSetupStatus, setupCheckError, useConsoleSetupStatus } from "@/hooks/useConsoleSetupStatus";
import "@/styles/setup-wizard-page.css";
import { ArrowRight, CheckCircle2, KeyRound, Plug, Puzzle, RefreshCw, ShieldCheck } from "lucide-react";
import { safeInternalRedirect } from "@/utils/safeInternalRedirect";
import brandMark from "@/assets/brand-avatar.png?url";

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
  const canEnter = setupCompleted && !checking && !pwdBusy;
  const canSave = known && !setupCompleted && !checking && !pwdBusy;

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
    <div className="setup-wizard-page page-viewport">
      <PageMasthead
        title={<><ShieldCheck className="panel__title-ico size-[1.15em] shrink-0 opacity-80" aria-hidden />首次设置</>}
        showNavIcon={false}
        actions={
          <Button
            type="button"
            variant="outline"
            icon={RefreshCw}
            iconMotion="spin"
            iconBusy={setupQ.isFetching}
            disabled={checking || pwdBusy}
            onClick={() => void recheckSetup()}
          >
            {setupQ.isFetching ? "检查中…" : "重新检查"}
          </Button>
        }
      />

      <div className="page-viewport__body">
        <Card className="setup-wizard-page__welcome">
          <div className="setup-wizard-page__welcome-mark" aria-hidden>
            <img src={brandMark} alt="" width={44} height={44} />
          </div>
          <div className="min-w-0">
            <div className="setup-wizard-page__card-head">
              <h2 className="text-lg font-semibold tracking-tight">欢迎使用 Pallas-Bot</h2>
              <Badge variant={setupCompleted ? "success" : known ? "warn" : "neutral"} size="compact">
                {setupCompleted ? "已就绪" : known ? "待设置" : checking ? "正在检查" : "未确认"}
              </Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {setupCompleted ? "安全设置已完成，可以开始使用控制台" : "完成安全设置即可使用控制台"}
            </p>
          </div>
        </Card>

        <div className="setup-wizard-page__grid">
          <Card className="min-w-0">
            <CardHeader className="gap-2 space-y-0 border-b setup-wizard-page__card-header">
              <div className="setup-wizard-page__card-head">
                <CardTitle withIcon><PanelTitleIcon icon={KeyRound} />更换控制台密钥</CardTitle>
                <Badge variant={setupCompleted ? "success" : "outline"} size="compact">
                  {setupCompleted ? "已完成" : "必需"}
                </Badge>
              </div>
              {setupCompleted ? null : <p className="text-sm text-muted-foreground">新密钥至少 6 个字符，首尾空格不计</p>}
            </CardHeader>
            <CardContent className="setup-wizard-page__card-content">
              {checking && !known ? (
                <ConsoleBlockSkeleton lines={2} label="正在检查首次设置状态" />
              ) : !known ? (
                <div className="alert alert--err" role="alert">{savedNeedsCheck ? "密钥已保存；" : ""}{setupCheckError(setupQ.error)}</div>
              ) : setupCompleted ? null : (
                <div className="alert alert--warn" role="status">
                  {setupQ.data?.default_password_active ? "默认密钥仍有效，更换后才能进入控制台" : "完成安全设置后才能访问其他页面"}
                </div>
              )}

              {setupCompleted ? (
                <div className="setup-wizard-page__completed">
                  <CheckCircle2 className="size-8 shrink-0 text-[var(--success)]" aria-hidden />
                  <div className="min-w-0">
                    <div className="font-medium">已更换控制台密钥</div>
                    <p className="mt-1 text-sm text-muted-foreground">后续可在偏好中修改密钥</p>
                  </div>
                </div>
              ) : (
                <form className="setup-wizard-page__form" onChange={() => setPwdErr("")}
                  onSubmit={(event) => { event.preventDefault(); void submitPassword(); }}>
                  {pwdErr ? <div className="alert alert--err" role="alert">{pwdErr}</div> : null}
                  <div className="setup-wizard-page__field">
                    <Label htmlFor="setup-new-key">新密钥</Label>
                    <PasswordInput variant="config" id="setup-new-key" name="new-password" fieldLabel="新密钥" maxLength={256} autoComplete="new-password" disabled={!canSave} value={p1} onChange={(e) => setP1(e.target.value)} />
                  </div>
                  <div className="setup-wizard-page__field">
                    <Label htmlFor="setup-confirm-key">确认密钥</Label>
                    <PasswordInput variant="config" id="setup-confirm-key" name="confirm-password" fieldLabel="确认密钥" maxLength={256} autoComplete="new-password" disabled={!canSave} value={p2} onChange={(e) => setP2(e.target.value)} />
                  </div>
                  <div className="setup-wizard-page__actions">
                    <Button type="submit" icon={KeyRound} disabled={!canSave}>
                      {pwdBusy ? "正在保存…" : "保存密钥"}
                    </Button>
                  </div>
                </form>
              )}
              <div className="setup-wizard-page__continue">
                {setupCompleted ? <Button asChild variant="outline"><Link to="/preferences#console-password">打开密钥设置</Link></Button> : null}
                {canEnter && redirectTarget !== "/" ? <Button asChild variant="ghost"><Link to="/">回到仪表盘</Link></Button> : null}
                <Button variant={setupCompleted ? "default" : "outline"} className="setup-wizard-page__continue-button" type="button" disabled={!canEnter} onClick={() => navigate(redirectTarget)}>
                  <span>继续到 {redirectTargetLabel}</span><ArrowRight aria-hidden />
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="min-w-0">
            <CardHeader className="gap-2 space-y-0 border-b setup-wizard-page__card-header">
              <div className="setup-wizard-page__card-head">
                <CardTitle>下一步</CardTitle>
                <Badge variant="outline" size="compact">按需配置</Badge>
              </div>
              <p className="text-sm text-muted-foreground">可稍后在控制台中完成</p>
            </CardHeader>
            <CardContent className="setup-wizard-page__card-content setup-wizard-page__optional">
              <section className="setup-wizard-page__optional-section">
                <CardTitle withIcon density="compact"><PanelTitleIcon icon={Plug} />接入 OneBot</CardTitle>
                <p className="text-sm text-muted-foreground">请自行准备并配置 OneBot 协议端，按其说明连接到 Bot，并遵守上游许可及适用规则</p>
                <div className="setup-wizard-page__actions">
                  {canEnter ? (
                    <Button asChild variant="outline"><Link to="/instances">查看实例与连接 <ArrowRight aria-hidden /></Link></Button>
                  ) : (
                    <Button type="button" variant="outline" disabled>{known ? "更换密钥后可查看实例" : "检查状态后可查看实例"}</Button>
                  )}
                </div>
              </section>
              <section className="setup-wizard-page__optional-section">
                <CardTitle withIcon density="compact"><PanelTitleIcon icon={Puzzle} />扩展与插件</CardTitle>
                <p className="text-sm text-muted-foreground">按需安装官方扩展；语料复读与群玩法不依赖 AI 服务</p>
                <div className="setup-wizard-page__actions">
                  {canEnter ? (
                    <>
                      <Button asChild variant="outline"><Link to="/plugin-store">打开插件商店 <ArrowRight aria-hidden /></Link></Button>
                      <Button asChild variant="ghost"><Link to="/plugins">查看插件列表</Link></Button>
                    </>
                  ) : (
                    <>
                      <Button type="button" variant="outline" disabled>打开插件商店</Button>
                      <Button type="button" variant="ghost" disabled>查看插件列表</Button>
                    </>
                  )}
                </div>
              </section>
            </CardContent>
          </Card>
        </div>

      </div>
    </div>
  );
}
