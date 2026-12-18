import { Navigate, useLocation } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import ConsolePageSkeleton from "@/components/ConsolePageSkeleton";
import { isKnownSetupStatus, setupCheckError, useConsoleSetupStatus } from "@/hooks/useConsoleSetupStatus";
import "@/styles/setup-wizard-page.css";

function allowsPendingSetup(pathname: string): boolean {
  return (
    pathname === "/setup" ||
    pathname === "/login" ||
    pathname === "/preferences" ||
    pathname.startsWith("/preferences/")
  );
}

export default function ConsoleSetupGuard({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const setupQ = useConsoleSetupStatus();
  const known = setupQ.isSuccess && isKnownSetupStatus(setupQ.data);

  if (!known) {
    // 后台复检失败保留已确认状态，避免卸载正在编辑的业务页；首次未知仍阻断。
    if (setupQ.isError && isKnownSetupStatus(setupQ.data) && !setupQ.data.requires_setup) return <>{children}</>;
    // 已打开的设置页可展示自己的错误与重试按钮；业务页不能在未知状态下挂载。
    if (isKnownSetupStatus(setupQ.data) && allowsPendingSetup(location.pathname)) return <>{children}</>;

    // 整页刷新会重新检查服务端状态，但这只是普通加载，不表示需要首次设置。
    // 保留门禁：没有可靠响应前不挂载业务页，也不信任客户端缓存。
    if (setupQ.isFetching || setupQ.isPending) return <ConsolePageSkeleton />;
    return (
      <main className="console-setup-gate">
        <section className="panel console-setup-gate__card" aria-labelledby="console-setup-gate-title">
          <h1 id="console-setup-gate-title">无法加载控制台</h1>
          <p className="alert alert--err" role="alert">{setupCheckError(setupQ.error)}</p>
          <Button type="button" icon={RefreshCw} onClick={() => void setupQ.refetch()}>重新检查</Button>
        </section>
      </main>
    );
  }

  if (setupQ.data?.requires_setup && !allowsPendingSetup(location.pathname)) {
    const redirect = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={{ pathname: "/setup", search: `?redirect=${encodeURIComponent(redirect)}` }} replace />;
  }

  return <>{children}</>;
}
