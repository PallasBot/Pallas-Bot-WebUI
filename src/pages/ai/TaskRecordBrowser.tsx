import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import { CardHeader, CardTitle } from "@/components/ui/card";
import { taskListStyles } from "./taskListStyles";

export function TaskBrowserHeader({ icon, title, hint, action, children }: {
  icon: LucideIcon; title: string; hint?: ReactNode; action?: ReactNode; children?: ReactNode;
}) {
  return <CardHeader className={"space-y-0 gap-2 p-3 sm:px-5 " + taskListStyles.header}>
    <div className="flex min-w-0 items-center justify-between gap-2">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
        <CardTitle withIcon className="min-w-0 flex-wrap gap-y-1"><PanelTitleIcon icon={icon} /><span className="shrink-0">{title}</span>
          {hint && <span className="min-w-0 text-xs font-normal text-muted-foreground">{hint}</span>}
        </CardTitle>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
    {children}
  </CardHeader>;
}

export function TaskRecordHeading({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">{children}</div>;
}
export function TaskRecordMeta({ children }: { children: ReactNode }) {
  return <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-muted-foreground">{children}</div>;
}
export function TaskRecordId({ id, full = false, label }: { id: string | number; full?: boolean; label?: string }) {
  const value = String(id);
  const compact = full || value.length <= 12 ? value : /^[a-f0-9]+$/i.test(value) ? value.slice(0, 8) : value.slice(0,4) + "…" + value.slice(-4);
  return <span className="min-w-0 font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]" title={value}>{label ? label + " " : ""}{compact}</span>;
}
export function TaskRecordRow({ children, actions, onOpen }: { children: ReactNode; actions: ReactNode; onOpen: () => void }) {
  return <li className={"rounded-sm hover:bg-muted/50 " + taskListStyles.adaptiveRow}>
    <div className={"cursor-pointer " + taskListStyles.rowSummary + " lg:basis-0"} onClick={event => {
      if (!(event.target as Element).closest("a,button,input,select,textarea,[role=button]")) onOpen();
    }}>{children}</div>
    <div className={"ml-auto " + taskListStyles.actions}>{actions}</div>
  </li>;
}
export const taskMetricGrid = "grid grid-cols-2 gap-x-3 gap-y-2 rounded-pallas-md bg-[var(--foundation-inset-fill)] p-3 xl:grid-cols-3";
export const taskBrowserToolbar = "console-control-row console-control-row--compact grid grid-cols-2 gap-2 lg:flex lg:flex-wrap";
