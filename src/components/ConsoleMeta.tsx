import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Read-only secondary facts. Use badges separately for real semantic states. */
export function ConsoleMetaRow({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-2.5 gap-y-1 text-xs leading-snug tabular-nums text-muted-foreground", className)}>{children}</span>;
}

export function ConsoleMetaItem({ icon: Icon, label, children, showLabel = false, title, outline = false }: {
  icon: LucideIcon; label: string; children: ReactNode; showLabel?: boolean; title?: string; outline?: boolean;
}) {
  return (
    <span className={cn("inline-flex min-w-0 max-w-full items-center gap-1", outline && "rounded-[min(6px,var(--radius-control,8px))] border border-[var(--surface-divider)] px-1.5 py-0.5 text-foreground")} title={title}>
      <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      <span className="min-w-0 [overflow-wrap:anywhere]">
        <span className={showLabel ? undefined : "sr-only"}>{label} </span>{children}
      </span>
    </span>
  );
}
