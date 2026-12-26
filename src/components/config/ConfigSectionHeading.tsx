import type { MouseEvent, ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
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

/** 给同一张平铺表单分节。主题色标题只是地标，不表示可点击或已选中。 */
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
      className={cn("config-section-heading min-w-0 space-y-1.5", onHeaderClick && "cursor-pointer select-none", className)}
      onClick={onHeaderClick ? handleHeaderClick : undefined}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <Heading id={id} className="config-section-heading__label inline-flex min-w-0 items-center gap-2 text-sm font-semibold leading-5 [overflow-wrap:anywhere]">
          <SlidersHorizontal className="size-4 shrink-0" aria-hidden />
          {title}
        </Heading>
        {trailing ? <div className="ml-auto shrink-0">{trailing}</div> : null}
      </div>
      {description ? <p className="text-xs leading-5 text-muted-foreground">{description}</p> : null}
    </header>
  );
}
