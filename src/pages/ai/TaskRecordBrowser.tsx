import type { ReactNode } from "react";
import { Bot, Users, UserRound, MessageCircle, CalendarClock, Timer, ListTree, Hash, type LucideIcon } from "lucide-react";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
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

/** Settings and refresh occupy the same compact row on each task record tab. */
export function TaskRecordControls({ label, description, toggle, refresh, children }: {
  label: ReactNode; description?: ReactNode; toggle?: ReactNode; refresh?: ReactNode; children?: ReactNode;
}) {
  return <Card className="min-w-0 space-y-2 px-3 py-2.5 text-sm">
    <div data-task-record-controls className="flex min-h-10 min-w-0 items-center gap-2">
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="font-medium">{label}</span>
        {description && <span className="text-xs text-muted-foreground">{description}</span>}
      </div>
      {toggle && <div className="flex shrink-0 items-center">{toggle}</div>}
      {refresh && <div className="shrink-0">{refresh}</div>}
    </div>
    {children}
  </Card>;
}

export function TaskRecordHeading({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">{children}</div>;
}
export function TaskRecordContextLine({ label, children }: { label: "原因" | "回复" | "进度"; children: ReactNode }) {
  return <p className="mt-1 line-clamp-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">
    <span className="font-medium">{label}：</span>{children}
  </p>;
}

/** List-only status column; details retain their existing compact headings. */
export function TaskRecordDiagnostics({ badges, children }: { badges: ReactNode; children?: ReactNode }) {
  return <div className="task-record-diagnostics">
    <div className="task-record-diagnostics__badges">{badges}</div>
    {children}
  </div>;
}

export function TaskRecordDiagnosticLine({ label, children, warning = false }: {
  label: "原因" | "进度" | "最近阶段"; children: string; warning?: boolean;
}) {
  return <p className={"task-record-diagnostic-line" + (warning ? " text-destructive" : "")} title={children}>
    <span className="font-medium">{label}：</span>{children}
  </p>;
}

export function TaskRecordTitle({ children }: { children: ReactNode }) {
  return <div className="min-w-0 line-clamp-2 font-semibold [overflow-wrap:anywhere]">{children}</div>;
}

export function TaskRecordSummary({ label, metrics }: { label: string; metrics: Array<[ReactNode, ReactNode]> }) {
  return <Card role="region" aria-label={label} className="task-record-summary">
    {metrics.map(([name, value], index) => <div className="min-w-0 px-4" key={index}>
      <div className="text-xs text-muted-foreground">{name}</div>
      <div className="mt-1 text-base font-semibold tabular-nums [overflow-wrap:anywhere] sm:text-lg">{value ?? "—"}</div>
    </div>)}
  </Card>;
}

export function TaskRecordMeta({ children }: { children: ReactNode }) {
  return <div className="task-record-meta">{children}</div>;
}

/** Identity tags are read-only metadata, not filter controls. */
const scopeKinds = {
  bot: { icon: Bot, label: "Bot" },
  group: { icon: Users, label: "群" },
  user: { icon: UserRound, label: "用户" },
  private: { icon: MessageCircle, label: "私聊" },
} as const;

export function TaskRecordScope({ kind, id }: { kind: "bot" | "group" | "user"; id: string | number }) {
  const privateChat = kind === "group" && String(id) === "0";
  const type = privateChat ? "private" : kind;
  const { icon: Icon, label } = scopeKinds[type];
  return <span className="task-record-scope" data-task-scope={type} title={privateChat ? label : `${label} ${id}`}>
    <Icon aria-hidden="true" />
    {privateChat ? <span>私聊</span> : <><span className="sr-only">{label} </span><span>{id}</span></>}
  </span>;
}

export function TaskRecordScopes({ children }: { children: ReactNode }) {
  return <div className="task-record-scopes">{children}</div>;
}

const factIcons = { time: CalendarClock, duration: Timer, events: ListTree } as const;

export function TaskRecordFact({ kind, children }: { kind: keyof typeof factIcons; children: ReactNode }) {
  const Icon = factIcons[kind];
  return <span className="task-record-fact"><Icon aria-hidden="true" /><span>{children}</span></span>;
}

export function TaskRecordFacts({ children }: { children: ReactNode }) {
  return <div className="task-record-facts">{children}</div>;
}

export function TaskRecordId({ id, full = false, label }: { id: string | number; full?: boolean; label?: string }) {
  const value = String(id);
  const compact = full || value.length <= 12 ? value : /^[a-f0-9]+$/i.test(value) ? value.slice(0, 8) : value.slice(0,4) + "…" + value.slice(-4);
  return <span className="task-record-fact task-record-id" title={value}>
    <Hash aria-hidden="true" /><span className="min-w-0 font-mono [overflow-wrap:anywhere]">{label ? label + " " : ""}{compact}</span>
  </span>;
}
export function TaskRecordRow({ diagnostics, children, actions, onOpen }: { diagnostics: ReactNode; children: ReactNode; actions: ReactNode; onOpen: () => void }) {
  return <li className={"task-record-row rounded-sm hover:bg-muted/50 " + taskListStyles.adaptiveRow}>
    <div className={"task-record-row__summary cursor-pointer " + taskListStyles.rowSummary} onClick={event => {
      if (!(event.target as Element).closest("a,button,input,select,textarea,[role=button]")) onOpen();
    }}>
      <div className="task-record-columns">
        {diagnostics}
        <div className="min-w-0">{children}</div>
      </div>
    </div>
    <div className={"ml-auto " + taskListStyles.actions}>{actions}</div>
  </li>;
}
export const taskMetricGrid = "grid grid-cols-2 gap-x-3 gap-y-2 rounded-pallas-md bg-[var(--foundation-inset-fill)] p-3 xl:grid-cols-3";
export const taskBrowserToolbar = "console-control-row console-control-row--compact grid grid-cols-2 gap-2 lg:flex lg:flex-wrap";
