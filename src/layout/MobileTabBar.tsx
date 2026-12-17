import { Link, useLocation } from "react-router-dom";
import { AI_OBSERVATION_DEFAULT_PATH } from "@/config/aiObservationSections";
import { aiWorkspaceLink, isAiWorkspace } from "@/config/aiWorkspaceNav";
import { MAIN_NAV_ITEMS, isLogErrorsPath, isNavActive } from "@/config/mainNav";
import type { MainNavItem } from "@/config/mainNav";
import { prefetchRouteChunk } from "@/utils/prefetchRoute";

type NavNotices = Partial<Record<string, string | null | undefined>>;

interface MobileTabBarProps {
  navNotices?: NavNotices;
}

const PRIMARY_TOS = ["/", "/logs", "/plugins", AI_OBSERVATION_DEFAULT_PATH] as const;

function tabItem(to: string): MainNavItem {
  return MAIN_NAV_ITEMS.find((item) => item.to === to) ?? MAIN_NAV_ITEMS[0];
}

const PRIMARY_TABS = PRIMARY_TOS.map((to) => tabItem(to));

export default function MobileTabBar({ navNotices = {} }: MobileTabBarProps) {
  const { pathname, search } = useLocation();

  return (
    <nav className="shell-mobile-tabbar" aria-label="底部导航">
      {PRIMARY_TABS.map((item) => {
        const ai = item.to === AI_OBSERVATION_DEFAULT_PATH;
        const active = ai ? isAiWorkspace(pathname) : isNavActive(pathname, item.to);
        const notice = navNotices[item.to];
        const Icon = item.icon;
        return (
          <Link
            key={item.to}
            to={ai ? aiWorkspaceLink(item.to, pathname, search) : item.to}
            className={`shell-mobile-tabbar__item${active ? " is-active" : ""}`}
            aria-current={active ? ((ai && pathname !== item.to) || isLogErrorsPath(pathname) ? "location" : "page") : undefined}
            onMouseEnter={() => prefetchRouteChunk(item.to)}
            onFocus={() => prefetchRouteChunk(item.to)}
            onTouchStart={() => prefetchRouteChunk(item.to)}
            title={notice ? `${item.label}（${notice}）` : item.label}
          >
            <span className="shell-mobile-tabbar__ico">
              <Icon width={20} height={20} strokeWidth={1.9} aria-hidden />
              {notice ? <span className="shell-mobile-tabbar__dot" aria-hidden /> : null}
            </span>
            <span className="shell-mobile-tabbar__label">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
