import { Ellipsis } from "lucide-react";
import { type CSSProperties, type MouseEvent, type PointerEvent, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAiWorkspaceLink } from "@/components/ai/AiWorkspaceNavigation";
import { AI_OBSERVATION_DEFAULT_PATH } from "@/config/aiObservationSections";
import { AI_WORKSPACE_ITEMS, activeAiWorkspaceItem, isAiWorkspace } from "@/config/aiWorkspaceNav";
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
  { to: "/tasks", label: "任务" },
  { to: AI_OBSERVATION_DEFAULT_PATH, label: "AI 观测" },
] as const;

const PRIMARY_TABS = PRIMARY_SHORTCUTS.flatMap(({ to, label }) => {
  const item = [...MAIN_NAV_ITEMS, ...AI_WORKSPACE_ITEMS].find((entry) => entry.to === to);
  return item ? [{ ...item, label }] : [];
});

const TAB_COUNT = PRIMARY_TABS.length + 1;
const DRAG_THRESHOLD_PX = 8;

export default function MobileTabBar({ navNotices = {}, menuOpen, onOpenMore }: MobileTabBarProps) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const workspaceLink = useAiWorkspaceLink();
  const currentAi = activeAiWorkspaceItem(pathname, search);
  const navRef = useRef<HTMLElement | null>(null);
  const moreBtnRef = useRef<HTMLButtonElement | null>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; moved: boolean } | null>(null);
  const suppressClickRef = useRef(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const isActive = (to: string) => {
    if (to === AI_OBSERVATION_DEFAULT_PATH) return currentAi?.section === "AI 观测";
    return isNavActive(pathname, to);
  };
  const primaryActiveIndex = PRIMARY_TABS.findIndex((item) => isActive(item.to));
  const moreActive = primaryActiveIndex < 0;
  const activeIndex = moreActive ? PRIMARY_TABS.length : primaryActiveIndex;
  const lensIndex = dragIndex ?? activeIndex;
  const moreHasNotice = Object.entries(navNotices).some(
    ([to, notice]) => Boolean(notice) && !PRIMARY_SHORTCUTS.some((item) => item.to === to),
  );

  const tabIndexFromClientX = (clientX: number): number => {
    const rect = navRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return activeIndex;
    const raw = ((clientX - rect.left) / rect.width) * TAB_COUNT - 0.5;
    return Math.max(0, Math.min(TAB_COUNT - 1, raw));
  };

  const handlePointerDown = (event: PointerEvent<HTMLElement>) => {
    if (document.documentElement.dataset.surfaceStyle !== "liquid") return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX, moved: false };
  };

  const handlePointerMove = (event: PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.moved && Math.abs(event.clientX - drag.startX) < DRAG_THRESHOLD_PX) return;
    if (!drag.moved) {
      drag.moved = true;
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    setDragIndex(tabIndexFromClientX(event.clientX));
  };

  const finishDrag = (event: PointerEvent<HTMLElement>, commit: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (!drag.moved) return;
    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);
    const targetIndex = Math.round(tabIndexFromClientX(event.clientX));
    setDragIndex(null);
    if (!commit) return;
    if (targetIndex >= PRIMARY_TABS.length) {
      moreBtnRef.current?.click();
      return;
    }
    const target = PRIMARY_TABS[targetIndex];
    if (!target) return;
    const to = isAiWorkspace(target.to) || target.to === "/tasks" ? workspaceLink(target.to) : target.to;
    navigate(to);
  };

  const navStyle = { "--tab-index": String(lensIndex) } as CSSProperties;

  return (
    <nav
      ref={navRef}
      className="shell-mobile-tabbar"
      aria-label="底部导航"
      data-dragging={dragIndex !== null ? "true" : undefined}
      style={navStyle}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(event) => finishDrag(event, true)}
      onPointerCancel={(event) => finishDrag(event, false)}
      onClickCapture={(event) => {
        if (suppressClickRef.current) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    >
      <span className="shell-mobile-tabbar__lens" aria-hidden />
      {PRIMARY_TABS.map((item) => {
        const active = isActive(item.to);
        const notice = navNotices[item.to];
        const Icon = item.icon;
        const to = isAiWorkspace(item.to) || item.to === "/tasks" ? workspaceLink(item.to) : item.to;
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
        ref={moreBtnRef}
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
