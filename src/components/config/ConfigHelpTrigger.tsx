import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CircleHelp } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

function isMobileViewport(): boolean {
  return typeof window !== "undefined" && window.innerWidth <= 560;
}

/** In a modal, keep the help within its bounds so its focus and scrolling remain in the active dialog. */
function portalHost(anchor: HTMLElement): HTMLElement {
  return anchor.closest<HTMLElement>(".ui-surface-dialog") ?? document.body;
}

function popoverPositionStyle(anchor: HTMLElement, container: HTMLElement): CSSProperties {
  const rect = anchor.getBoundingClientRect();
  const inDialog = container !== document.body;
  const parent = inDialog ? container.getBoundingClientRect() : null;
  const edge = 8;
  const gap = 10;
  const boundaryLeft = Math.max(0, parent?.left ?? 0);
  const boundaryRight = Math.min(window.innerWidth, parent?.right ?? window.innerWidth);
  const boundaryTop = Math.max(0, parent?.top ?? 0);
  const boundaryBottom = Math.min(window.innerHeight, parent?.bottom ?? window.innerHeight);
  const maxWidth = Math.min(380, Math.max(0, boundaryRight - boundaryLeft - edge * 2));
  const left = Math.min(Math.max(boundaryLeft + edge, rect.left), Math.max(boundaryLeft + edge, boundaryRight - maxWidth - edge));
  const preferredMax = Math.min(window.innerHeight * 0.72, 640);
  const spaceBelow = boundaryBottom - rect.bottom - gap - edge;
  const spaceAbove = rect.top - gap - boundaryTop - edge;
  const placeBelow = spaceBelow >= 160 || spaceBelow >= spaceAbove;
  const maxHeight = Math.max(0, Math.min(preferredMax, placeBelow ? spaceBelow : spaceAbove));
  const horizontalOrigin = parent ? parent.left + container.clientLeft - container.scrollLeft : 0;
  const verticalOrigin = parent ? parent.top + container.clientTop - container.scrollTop : 0;
  const bottomOrigin = inDialog ? verticalOrigin + container.clientHeight : window.innerHeight;
  return {
    position: inDialog ? "absolute" : "fixed",
    left: left - horizontalOrigin,
    minWidth: Math.min(240, maxWidth),
    width: maxWidth,
    maxHeight,
    ...(placeBelow
      ? { top: rect.bottom + gap - verticalOrigin }
      : { bottom: bottomOrigin - rect.top + gap }),
  };
}

/** Shared field-help popover, with a full dialog on narrow screens. */
export default function ConfigHelpTrigger({
  title,
  hasDescription = true,
  dialogDescription = "查看说明",
  children,
}: {
  title: string;
  hasDescription?: boolean;
  dialogDescription?: string;
  children: ReactNode;
}) {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [popoverStyle, setPopoverStyle] = useState<CSSProperties>({});
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const pinnedRef = useRef(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const closePopover = useCallback(() => {
    setPopoverOpen(false);
    setPinned(false);
    pinnedRef.current = false;
    clearCloseTimer();
  }, [clearCloseTimer]);

  const openPopover = useCallback(
    (anchor: HTMLElement, nextPinned: boolean) => {
      clearCloseTimer();
      const nextContainer = portalHost(anchor);
      setContainer(nextContainer);
      setPopoverOpen(true);
      setPinned(nextPinned);
      pinnedRef.current = nextPinned;
      setPopoverStyle(popoverPositionStyle(anchor, nextContainer));
    },
    [clearCloseTimer],
  );

  function onHelpClick(event: React.MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    if (isMobileViewport()) {
      closePopover();
      setDialogOpen(true);
      return;
    }
    if (popoverOpen && pinnedRef.current) {
      closePopover();
      return;
    }
    openPopover(event.currentTarget, true);
  }

  function onHelpHover(event: React.MouseEvent<HTMLButtonElement>) {
    if (isMobileViewport()) return;
    clearCloseTimer();
    if (pinnedRef.current && popoverOpen) return;
    openPopover(event.currentTarget, false);
  }

  function onHelpHoverLeave() {
    if (pinnedRef.current) return;
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      if (!pinnedRef.current) closePopover();
    }, 120);
  }

  // A click/keyboard activation pins the panel. Focus its scroll region, not the page.
  useLayoutEffect(() => {
    if (popoverOpen && pinned) scrollRef.current?.focus({ preventScroll: true });
  }, [popoverOpen, pinned]);

  useEffect(() => {
    if (!popoverOpen) return;

    function onKeydown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (hostRef.current?.contains(document.activeElement)) {
        anchorRef.current?.focus({ preventScroll: true });
      }
      closePopover();
      // Escape dismisses the help first, rather than also closing an owning dialog.
      event.preventDefault();
      event.stopPropagation();
    }
    function onPointerDown(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (hostRef.current?.contains(target) || anchorRef.current?.contains(target)) return;
      closePopover();
    }
    function onViewportChange() {
      closePopover();
    }
    function onScroll(event: Event) {
      // scroll doesn't bubble, but capture on window sees both page AND panel scrolling.
      if (event.target instanceof Node && hostRef.current?.contains(event.target)) return;
      closePopover();
    }

    window.addEventListener("keydown", onKeydown, true);
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("resize", onViewportChange);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("keydown", onKeydown, true);
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [popoverOpen, closePopover]);

  useEffect(() => () => clearCloseTimer(), [clearCloseTimer]);

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        className={cn("plugin-config-form-item__help-btn", hasDescription && "plugin-config-form-item__help-btn--has-desc")}
        aria-expanded={popoverOpen || dialogOpen}
        aria-haspopup="dialog"
        aria-label={`查看 ${title} 说明`}
        onClick={onHelpClick}
        onMouseEnter={onHelpHover}
        onMouseLeave={onHelpHoverLeave}
      >
        <CircleHelp className="plugin-config-form-item__help-icon" aria-hidden="true" />
      </button>

      {popoverOpen && container
        ? createPortal(
            <div
              ref={hostRef}
              className="plugin-config-field-popover"
              style={popoverStyle}
              role="tooltip"
              onClick={(e) => e.stopPropagation()}
              onMouseEnter={clearCloseTimer}
              onMouseLeave={onHelpHoverLeave}
            >
              <div ref={scrollRef} tabIndex={0} className="plugin-config-field-popover__scroll">
                {children}
              </div>
            </div>,
            container,
          )
        : null}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent
          className="plugin-config-field-dialog max-w-[min(760px,calc(100vw-32px))]"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            anchorRef.current?.focus({ preventScroll: true });
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{dialogDescription}</DialogDescription>
          </DialogHeader>
          <div className="plugin-config-field-popover plugin-config-field-popover--dialog min-h-0">
            <div tabIndex={0} className="plugin-config-field-popover__scroll">
              {children}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
