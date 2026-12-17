import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type ConfigSectionHeadingProps = {
  title: string;
  description?: ReactNode;
  trailing?: ReactNode;
  as?: "h3" | "h4";
  id?: string;
  className?: string;
};

/** 给同一张长表单分节。标题只是地标，不表示可点击或已选中。 */
export default function ConfigSectionHeading({ title, description, trailing, as: Heading = "h3", id, className }: ConfigSectionHeadingProps) {
  return (
    <header className={cn("min-w-0 space-y-1.5", className)}>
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
