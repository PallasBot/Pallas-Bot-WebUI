import { useEffect, useRef, type ReactNode } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

export type SegTabOption = {
  value: string;
  label: string;
  className?: string;
  title?: string;
  icon?: ReactNode;
};

type Props = {
  value: string;
  onValueChange: (value: string) => void;
  options: readonly SegTabOption[];
  /** Optional TabsContent children share this root and its accessible IDs. */
  children?: ReactNode;
  ariaLabel?: string;
  className?: string;
  /** 透传给 TabsList（宽度 / 布局等） */
  listClassName?: string;
  /** Optional sibling above the tab strip, inside a shared toolbar frame. */
  listHeader?: ReactNode;
  listFrameClassName?: string;
  /** 占满容器宽度，Trigger 均分（原 console-view-toggle--full） */
  full?: boolean;
  /** 窄屏轨道撑满时，同步均分所有选项。 */
  fullOnNarrow?: boolean;
  /** default 为 40px 外轨，toolbar 为 36px 紧凑外轨。 */
  size?: "default" | "toolbar";
  disabled?: boolean;
  activationMode?: "automatic" | "manual";
  /**
   * muted：兼容旧分段；accent：页面级白底分段；inset：面板内浅灰分段。
   * accent 和 inset 共用强调色选中态。
   */
  tone?: "muted" | "accent" | "inset";
};

/**
 * 分段 Tabs（TabsList + TabsTrigger）。
 * 高度和内边距由共用 tab token 定义；可按页面保留自适应分行。
 */
export default function SegTabs({
  value,
  onValueChange,
  options,
  children,
  ariaLabel,
  className,
  listClassName,
  listHeader,
  listFrameClassName,
  full = false,
  fullOnNarrow = false,
  size = "default",
  disabled = false,
  activationMode,
  tone = "muted",
}: Props) {
  const toolbar = size === "toolbar";
  const listRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const list = listRef.current;
    const indicator = indicatorRef.current;
    if (!list || !indicator) return;

    const updateIndicator = () => {
      const active = list.querySelector<HTMLElement>('[role="tab"][data-state="active"]');
      if (!active) {
        delete indicator.dataset.ready;
        return;
      }
      const listRect = list.getBoundingClientRect();
      const activeRect = active.getBoundingClientRect();
      // Absolute coordinates are anchored inside the tablist border and scroll with its content.
      indicator.style.left = `${activeRect.left - listRect.left - list.clientLeft + list.scrollLeft}px`;
      indicator.style.top = `${activeRect.top - listRect.top - list.clientTop + list.scrollTop}px`;
      indicator.style.width = `${activeRect.width}px`;
      indicator.style.height = `${activeRect.height}px`;
      indicator.dataset.ready = "true";
    };

    updateIndicator();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateIndicator);
    observer?.observe(list);
    list.querySelectorAll<HTMLElement>('[role="tab"]').forEach((tab) => observer?.observe(tab));
    window.addEventListener("resize", updateIndicator);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateIndicator);
    };
  }, [options, value]);

  const list = (
    <TabsList
      aria-label={ariaLabel}
      ref={listRef}
      className={cn(
        "seg-tabs__list relative",
        tone !== "muted" && "seg-tabs--accent",
        tone === "inset" && "seg-tabs--inset",
        toolbar && "ui-tabs-list--compact",
        full && "flex w-full",
        fullOnNarrow && "seg-tabs__list--full-narrow",
        listClassName,
      )}
    >
      <span ref={indicatorRef} className="seg-tabs__indicator" aria-hidden />
      {options.map((opt) => (
        <TabsTrigger
          key={opt.value}
          value={opt.value}
          disabled={disabled}
          title={opt.title}
          className={cn("seg-tabs__trigger relative z-[1]", full && "flex-1", toolbar && "px-2.5", opt.className)}
        >
          {opt.icon}
          <span className="seg-tabs__label">{opt.label}</span>
        </TabsTrigger>
      ))}
    </TabsList>
  );

  return (
    <Tabs
      value={value}
      onValueChange={onValueChange}
      activationMode={activationMode}
      className={cn("shrink-0", full && "w-full max-w-full", fullOnNarrow && "seg-tabs--full-narrow-root min-w-0", className)}
    >
      {listHeader || listFrameClassName ? (
        <div className={listFrameClassName}>{listHeader}{list}</div>
      ) : list}
      {children}
    </Tabs>
  );
}
