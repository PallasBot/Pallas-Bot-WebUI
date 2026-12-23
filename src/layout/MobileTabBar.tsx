import { Ellipsis } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import type { MouseEvent } from "react";
import { useAiWorkspaceLink } from "@/components/ai/AiWorkspaceNavigation";
import { activeAiWorkspaceItem, AI_WORKSPACE_ITEMS, isAiWorkspace } from "@/config/aiWorkspaceNav";
import { AI_OBSERVATION_DEFAULT_PATH } from "@/config/aiObservationSections";
import { MAIN_NAV_ITEMS, isNavActive } from "@/config/mainNav";
import { prefetchRouteChunk } from "@/utils/prefetchRoute";

type NavNotices = Partial<Record<string, string | null | undefined>>;

interface MobileTabBarProps {
  navNotices?: NavNotices;
  menuOpen: boolean;
  onOpenMore: (event: MouseEvent<HTMLButtonElement>) => void;
}

const PRIMARY_SHORTCUTS = [
  { to: "/", label: "仪表盘" },
  { to: "/repeater", label: "复读" },
  { to: "/ai/tasks", label: "任务" },
  { to: AI_OBSERVATION_DEFAULT_PATH, label: "AI 观测" },
] as const;

const PRIMARY_TABS = PRIMARY_SHORTCUTS.flatMap(({ to, label }) => {
  const item = [...MAIN_NAV_ITEMS, ...AI_WORKSPACE_ITEMS].find((entry) => entry.to === to);
  return item ? [{ ...item, label }] : [];
});

export default function MobileTabBar({ navNotices = {}, menuOpen, onOpenMore }: MobileTabBarProps) {
  const { pathname, search } = useLocation();
  const workspaceLink = useAiWorkspaceLink();
  const currentAi = activeAiWorkspaceItem(pathname, search);
  const isActive = (to: string) => {
    // Tasks has its own shortcut; all other observation pages share AI 观测.
    if (to === AI_OBSERVATION_DEFAULT_PATH) return currentAi?.section === "AI 观测" && currentAi.to !== "/ai/tasks";
    return isAiWorkspace(to) ? currentAi?.to === to : isNavActive(pathname, to);
  };
  const moreActive = !PRIMARY_TABS.some((item) => isActive(item.to));
  const moreHasNotice = Object.entries(navNotices).some(
    ([to, notice]) => Boolean(notice) && !PRIMARY_SHORTCUTS.some((item) => item.to === to),
  );

  return (
    <nav className="shell-mobile-tabbar" aria-label="底部导航">
      {PRIMARY_TABS.map((item) => {
        const active = isActive(item.to);
        const notice = navNotices[item.to];
        const Icon = item.icon;
        const to = isAiWorkspace(item.to) ? workspaceLink(item.to) : item.to;
        return (
          <Link
            key={item.to}
            to={to}
            className={`shell-mobile-tabbar__item${active ? " is-active" : ""}`}
            aria-current={active ? (pathname === item.to ? "page" : "location") : undefined}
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
      <button
        type="button"
        className={`shell-mobile-tabbar__item${moreActive ? " is-active" : ""}`}
        aria-current={moreActive ? "location" : undefined}
        aria-haspopup="dialog"
        aria-expanded={menuOpen}
        onClick={onOpenMore}
        title={moreHasNotice ? "更多（有未读提醒）" : "更多"}
      >
        <span className="shell-mobile-tabbar__ico">
          <Ellipsis width={20} height={20} strokeWidth={1.9} aria-hidden />
          {moreHasNotice ? <span className="shell-mobile-tabbar__dot" aria-hidden /> : null}
        </span>
        <span className="shell-mobile-tabbar__label">更多</span>
      </button>
    </nav>
  );
}
