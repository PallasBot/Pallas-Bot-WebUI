import { useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { AlertTriangle, FileQuestion, Home, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import BtnIco from "@/components/BtnIco";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** A controlled fallback: never render error objects, stack traces or URL parameters. */
export default function RouteRecoveryPage({
  kind = "error",
  standalone = false,
}: {
  kind?: "error" | "not-found";
  standalone?: boolean;
}) {
  const { pathname } = useLocation();
  const heading = useRef<HTMLHeadingElement>(null);
  const notFound = kind === "not-found";
  const title = notFound ? "页面不存在" : "页面加载异常";
  const Icon = notFound ? FileQuestion : AlertTriangle;

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [kind]);

  return (
    <section
      aria-labelledby="route-recovery-title"
      className={cn(
        "grid min-w-0 place-items-center px-3 py-8",
        standalone ? "min-h-[100dvh]" : "min-h-[min(55dvh,24rem)]",
      )}
    >
      <Card className="flex w-full max-w-md min-w-0 flex-col items-center gap-4 p-6 text-center sm:p-8">
        <div className="flex size-12 items-center justify-center rounded-lg border bg-muted/40 text-muted-foreground">
          <Icon className="size-6" aria-hidden />
        </div>
        <div className="space-y-2">
          <h1 ref={heading} tabIndex={-1} id="route-recovery-title"
            className="text-lg font-semibold tracking-tight outline-none">
            {title}
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {notFound
              ? "链接可能已经变更，或该页面已移除"
              : "页面暂时无法显示，可重新加载，或返回仪表盘继续使用"}
          </p>
          {!notFound && <p className="text-xs text-muted-foreground">重新加载可能丢失未保存的修改</p>}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {!notFound && (
            <Button type="button" icon={RefreshCw} iconMotion="spin"
              onClick={() => window.location.reload()}>重新加载</Button>
          )}
          {(notFound || pathname !== "/") && (
            <Button variant={notFound ? "default" : "outline"} asChild>
              <Link to="/" replace>
                <BtnIco icon={Home} />
                返回仪表盘
              </Link>
            </Button>
          )}
        </div>
      </Card>
    </section>
  );
}
