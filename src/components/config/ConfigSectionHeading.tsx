import type { MouseEvent, ReactNode } from "react";
import { cn } from "@/lib/utils";

type ConfigSectionHeadingProps = {
  title: string;
  description?: ReactNode;
  trailing?: ReactNode;
  as?: "h3" | "h4";
  id?: string;
  className?: string;
  /** 可折叠分区：点击标题行也能展开/收起（按钮自身不重复触发）。 */
  onHeaderClick?: () => void;
};

/** 给同一张长表单分节。标题只是地标，不表示可点击或已选中。 */
export default function ConfigSectionHeading({
  title,
  description,
  trailing,
  as: Heading = "h3",
  id,
  className,
  onHeaderClick,
}: ConfigSectionHeadingProps) {
  function handleHeaderClick(event: MouseEvent<HTMLElement>) {
    if (!onHeaderClick) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, a, input, textarea, select, [role='switch'], [role='combobox']")) return;
    onHeaderClick();
  }
  return (
    <header
      className={cn("min-w-0 space-y-1.5", onHeaderClick && "cursor-pointer select-none", className)}
      onClick={onHeaderClick ? handleHeaderClick : undefined}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <Heading id={id} className="min-w-0 shrink rounded-[4px] bg-[var(--primary)] px-2 py-0.5 text-sm font-semibold leading-5 text-[var(--primary-foreground)] [overflow-wrap:anywhere]">
          {title}
        </Heading>
        <span aria-hidden="true" className="h-px min-w-3 flex-1 bg-pallas-border" />
        {trailing ? <div className="shrink-0">{trailing}</div> : null}
      </div>
      {description ? <p className="text-xs leading-5 text-muted-foreground">{description}</p> : null}
    </header>
  );
}
