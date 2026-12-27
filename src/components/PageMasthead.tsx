import type { ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { mainNavIconForPath } from "@/config/mainNav";
import { cn } from "@/lib/utils";

/** 控制台页头（shadcn/Tailwind），不依赖 hub `.console-hub-page__*`。 */
export default function PageMasthead({
  title,
  description,
  meta,
  actions,
  className,
  hideLeadOnNarrow = true,
  showNavIcon = true,
  responsiveActions = false,
}: {
  title: ReactNode;
  description?: ReactNode;
  /** Visible secondary metadata or semantic state, including on narrow screens. */
  meta?: ReactNode;
  actions?: ReactNode;
  className?: string;
  hideLeadOnNarrow?: boolean;
  /** 默认按路由挂侧栏同款图标；无匹配项则不渲染 */
  showNavIcon?: boolean;
  /** Keep actions beside the title when they fit; wrap them below on very narrow screens. */
  responsiveActions?: boolean;
}) {
  const { pathname } = useLocation();
  const NavIcon = showNavIcon ? mainNavIconForPath(pathname) : undefined;

  return (
    <header
      className={cn(
        /* 底边距由 --console-page-masthead-gap（.page-masthead）；父级有 gap 时 CSS 归零。
         * 有 actions 时窄屏也保持「标题左 · 操作右」，勿再叠到标题下方。 */
        "page-masthead flex flex-row items-center justify-between gap-2 sm:items-start sm:gap-3",
        responsiveActions && "page-masthead--responsive-actions",
        meta && "page-masthead--with-meta flex-wrap gap-y-1",
        className,
      )}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <h1 className="flex items-center gap-1.5 text-[length:var(--console-page-title-size,1.15rem)] font-semibold tracking-tight text-pallas-foreground">
          {NavIcon ? (
            <NavIcon className="panel__title-ico size-[1.15em] shrink-0 opacity-80" aria-hidden strokeWidth={2} />
          ) : null}
          {title}
        </h1>
        {description ? (
          <p
            className={cn(
              "text-[length:var(--console-page-lead-size,0.75rem)] leading-relaxed text-muted-foreground",
              hideLeadOnNarrow ? "hidden sm:block" : undefined,
            )}
          >
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="page-masthead__actions console-control-row flex shrink-0 flex-nowrap items-center gap-1.5 sm:gap-2">{actions}</div>
      ) : null}
      {meta ? <div className="min-w-0 flex basis-full flex-wrap items-center gap-x-2 gap-y-1">{meta}</div> : null}
    </header>
  );
}
