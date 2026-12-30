import { Ellipsis, Search } from "lucide-react";
import { type CSSProperties, type PointerEvent, useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAiWorkspaceLink } from "@/components/ai/AiWorkspaceNavigation";
import { AI_OBSERVATION_DEFAULT_PATH } from "@/config/aiObservationSections";
import { AI_WORKSPACE_ITEMS, activeAiWorkspaceItem, isAiWorkspace } from "@/config/aiWorkspaceNav";
import { MAIN_NAV_ITEMS, isNavActive } from "@/config/mainNav";
import {
  JELLY_ASPECT,
  JELLY_SPRING,
  OVERDRAG_LIMIT,
  POSITION_SPRING,
  jellyStretchFromVelocity,
  rubberBand,
  stepSpring,
} from "@/theme/liquidSpring";
import { prefetchRouteChunk } from "@/utils/prefetchRoute";

type NavNotices = Partial<Record<string, string | null | undefined>>;

interface MobileTabBarProps {
  navNotices?: NavNotices;
  menuOpen: boolean;
  onOpenMore: (trigger: HTMLButtonElement) => void;
  onOpenSearch: (trigger: HTMLButtonElement) => void;
}

const PRIMARY_SHORTCUTS = [
  { to: "/", label: "仪表盘" },
  { to: "/tasks", label: "任务" },
  { to: AI_OBSERVATION_DEFAULT_PATH, label: "AI 观测" },
] as const;

const PRIMARY_TABS = PRIMARY_SHORTCUTS.flatMap(({ to, label }) => {
  const item = [...MAIN_NAV_ITEMS, ...AI_WORKSPACE_ITEMS].find((entry) => entry.to === to);
  return item ? [{ ...item, label }] : [];
});

const TAB_COUNT = PRIMARY_TABS.length + 1;
const DRAG_THRESHOLD_PX = 5;

function isMotionReduced(): boolean {
  if (typeof document === "undefined") return true;
  if (document.documentElement.dataset.mobileDock !== "liquid" || document.documentElement.dataset.motion !== "standard") return true;
  return Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

interface DragSession {
  pointerId: number;
  startX: number;
  lastX: number;
  lastTime: number;
  moved: boolean;
}

export default function MobileTabBar({ navNotices = {}, menuOpen, onOpenMore, onOpenSearch }: MobileTabBarProps) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const workspaceLink = useAiWorkspaceLink();
  const currentAi = activeAiWorkspaceItem(pathname, search);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const moreBtnRef = useRef<HTMLButtonElement | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const suppressClickRef = useRef(false);
  const jellyResetTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);

  const isActive = (to: string) => {
    if (to === AI_OBSERVATION_DEFAULT_PATH) return currentAi?.section === "AI 观测";
    return isNavActive(pathname, to);
  };
  const primaryActiveIndex = PRIMARY_TABS.findIndex((item) => isActive(item.to));
  const moreActive = primaryActiveIndex < 0;
  const activeIndex = moreActive ? PRIMARY_TABS.length : primaryActiveIndex;

  const posSpringRef = useRef({ value: activeIndex, velocity: 0 });
  const posTargetRef = useRef(activeIndex);
  const jellySpringRef = useRef({ value: 0, velocity: 0 });
  const jellyTargetRef = useRef(0);

  const [lifted, setLifted] = useState(false);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);

  const applyLensVars = useCallback((pos: number, stretch: number) => {
    const el = dockRef.current;
    if (!el) return;
    el.style.setProperty("--tab-index", pos.toFixed(4));
    el.style.setProperty("--lens-sx", (1 + stretch).toFixed(4));
    el.style.setProperty("--lens-sy", Math.max(0.74, 1 - stretch * JELLY_ASPECT).toFixed(4));
  }, []);

  const startPhysicsLoop = useCallback(() => {
    if (isMotionReduced()) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      posSpringRef.current = { value: posTargetRef.current, velocity: 0 };
      jellySpringRef.current = { value: 0, velocity: 0 };
      applyLensVars(posTargetRef.current, 0);
      return;
    }
    if (rafRef.current !== null) return;
    lastFrameRef.current = performance.now();
    const tick = (now: number) => {
      const dt = (now - lastFrameRef.current) / 1000;
      lastFrameRef.current = now;
      const posSettled = stepSpring(posSpringRef.current, posTargetRef.current, POSITION_SPRING, dt);
      const jellySettled = stepSpring(jellySpringRef.current, jellyTargetRef.current, JELLY_SPRING, dt);
      applyLensVars(posSpringRef.current.value, jellySpringRef.current.value);
      if (posSettled && jellySettled) {
        rafRef.current = null;
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [applyLensVars]);

  useEffect(() => {
    if (!dragRef.current) {
      posTargetRef.current = activeIndex;
      startPhysicsLoop();
    }
  }, [activeIndex, startPhysicsLoop]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      if (jellyResetTimerRef.current !== null) window.clearTimeout(jellyResetTimerRef.current);
      jellyResetTimerRef.current = null;
    };
  }, []);

  const moreHasNotice = Object.entries(navNotices).some(
    ([to, notice]) => Boolean(notice) && !PRIMARY_SHORTCUTS.some((item) => item.to === to),
  );

  const rawIndexFromClientX = (clientX: number): { clamped: number; visual: number; glowPct: number } => {
    const rect = dockRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return { clamped: activeIndex, visual: activeIndex, glowPct: 50 };
    const tabs = dockRef.current?.querySelectorAll<HTMLElement>(".shell-mobile-tabbar__item");
    const first = tabs?.[0]?.getBoundingClientRect();
    const last = tabs?.[TAB_COUNT - 1]?.getBoundingClientRect();
    const ratio = (clientX - rect.left) / rect.width;
    const raw = first && last && last.right > first.left
      ? (clientX - first.left) / (last.right - first.left) * TAB_COUNT - 0.5
      : ratio * TAB_COUNT - 0.5;
    const maxIdx = TAB_COUNT - 1;
    let visual = raw;
    if (raw < 0) visual = rubberBand(raw, OVERDRAG_LIMIT);
    else if (raw > maxIdx) visual = maxIdx + rubberBand(raw - maxIdx, OVERDRAG_LIMIT);
    const clamped = Math.max(0, Math.min(maxIdx, Math.round(raw)));
    const glowPct = Math.max(0, Math.min(100, ratio * 100));
    return { clamped, visual, glowPct };
  };

  const scheduleJellyRest = () => {
    if (jellyResetTimerRef.current !== null) window.clearTimeout(jellyResetTimerRef.current);
    jellyResetTimerRef.current = window.setTimeout(() => {
      jellyTargetRef.current = 0;
      jellyResetTimerRef.current = null;
      startPhysicsLoop();
    }, 65);
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (document.documentElement.dataset.mobileDock !== "liquid") return;
    if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
    const { glowPct } = rawIndexFromClientX(event.clientX);
    dockRef.current?.style.setProperty("--glow-x", `${glowPct.toFixed(1)}%`);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      lastX: event.clientX,
      lastTime: performance.now(),
      moved: false,
    };
    setLifted(!isMotionReduced());
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const now = performance.now();
    const { clamped, visual, glowPct } = rawIndexFromClientX(event.clientX);
    dockRef.current?.style.setProperty("--glow-x", `${glowPct.toFixed(1)}%`);

    if (!drag.moved && Math.abs(event.clientX - drag.startX) < DRAG_THRESHOLD_PX) return;
    if (!drag.moved) {
      drag.moved = true;
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }

    const dtMs = Math.max(1, now - drag.lastTime);
    const velocity = (event.clientX - drag.lastX) / dtMs;
    drag.lastX = event.clientX;
    drag.lastTime = now;

    posTargetRef.current = visual;
    jellyTargetRef.current = isMotionReduced() ? 0 : jellyStretchFromVelocity(velocity);
    setPreviewIndex(clamped);
    scheduleJellyRest();
    startPhysicsLoop();
  };

  const finishDrag = (event: PointerEvent<HTMLDivElement>, commit: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setLifted(false);
    setPreviewIndex(null);
    jellyTargetRef.current = 0;

    if (!drag.moved) {
      posTargetRef.current = activeIndex;
      startPhysicsLoop();
      return;
    }

    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);

    const { clamped: targetIndex } = rawIndexFromClientX(event.clientX);
    posTargetRef.current = commit ? targetIndex : activeIndex;
    startPhysicsLoop();
    if (!commit) return;
    if (targetIndex >= PRIMARY_TABS.length) {
      if (moreBtnRef.current) onOpenMore(moreBtnRef.current);
      return;
    }
    const target = PRIMARY_TABS[targetIndex];
    if (!target) return;
    const to = isAiWorkspace(target.to) || target.to === "/tasks" ? workspaceLink(target.to) : target.to;
    navigate(to);
  };

  const dockStyle = { "--tab-index": String(activeIndex) } as CSSProperties;

  return (
    <nav className="shell-mobile-tabbar" aria-label="底部导航">
      <div
        ref={dockRef}
        className="shell-mobile-tabbar__dock"
        data-lifted={lifted ? "true" : undefined}
        style={dockStyle}
        onDragStart={(event) => event.preventDefault()}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => finishDrag(event, true)}
        onPointerCancel={(event) => finishDrag(event, false)}
        onLostPointerCapture={(event) => {
          if (event.target === event.currentTarget) finishDrag(event, false);
        }}
        onClickCapture={(event) => {
          if (suppressClickRef.current && event.detail !== 0) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      >
        <span className="shell-mobile-tabbar__glow" aria-hidden />
        <span className="shell-mobile-tabbar__lens" aria-hidden />
        {PRIMARY_TABS.map((item, idx) => {
          const active = previewIndex !== null ? previewIndex === idx : isActive(item.to);
          const notice = navNotices[item.to];
          const Icon = item.icon;
          const to = isAiWorkspace(item.to) || item.to === "/tasks" ? workspaceLink(item.to) : item.to;
          return (
            <Link
              key={item.to}
              to={to}
              draggable={false}
              className={`shell-mobile-tabbar__item${active ? " is-active" : ""}`}
              aria-current={isActive(item.to) ? (pathname === item.to ? "page" : "location") : undefined}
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
          className={`shell-mobile-tabbar__item${(previewIndex !== null ? previewIndex === PRIMARY_TABS.length : moreActive) ? " is-active" : ""}`}
          aria-current={moreActive ? "location" : undefined}
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          onClick={(event) => onOpenMore(event.currentTarget)}
          title={moreHasNotice ? "更多（有未读提醒）" : "更多"}
        >
          <span className="shell-mobile-tabbar__ico">
            <Ellipsis width={20} height={20} strokeWidth={1.9} aria-hidden />
            {moreHasNotice ? <span className="shell-mobile-tabbar__dot" aria-hidden /> : null}
          </span>
          <span className="shell-mobile-tabbar__label">更多</span>
        </button>
      </div>
      <button
        type="button"
        className="shell-mobile-tabbar__search"
        aria-label="全局搜索"
        title="全局搜索"
        onClick={(event) => onOpenSearch(event.currentTarget)}
      >
        <Search width={20} height={20} strokeWidth={2} aria-hidden />
        <span className="sr-only shell-mobile-tabbar__label">搜索</span>
      </button>
    </nav>
  );
}
