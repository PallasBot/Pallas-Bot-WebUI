import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export default function AiConfigCard({
  icon: Icon,
  title,
  description,
  actions,
  children,
  className,
}: {
  icon?: LucideIcon;
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const hasHeader = title != null || actions != null;
  return (
    <section className={cn("space-y-3", className)}>
      {hasHeader ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            {title != null ? (
              <h2 className="flex items-center gap-2 text-lg font-bold leading-tight">
                {Icon ? <Icon className="size-5 shrink-0 text-primary" aria-hidden /> : null}
                <span className="min-w-0 truncate">{title}</span>
              </h2>
            ) : null}
            {description ? <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p> : null}
          </div>
          {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      <div className="min-w-0">{children}</div>
    </section>
  );
}
