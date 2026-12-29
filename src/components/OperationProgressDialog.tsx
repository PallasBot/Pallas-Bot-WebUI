import type { ReactNode } from "react";
import { Activity, AlertCircle, Check, Circle, LoaderCircle } from "lucide-react";
import brandAvatarUrl from "@/assets/brand-avatar.png?url";
import TaskProgressTrack, { taskProgressPercent } from "@/components/TaskProgressTrack";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import "@/styles/bot-restart-dialog.css";

export type OperationStepState = "pending" | "active" | "done" | "uncertain" | "failed";
export type OperationStep = { label: string; state: OperationStepState };
const stateLabels = { pending: "待处理", active: "进行中", done: "已完成", uncertain: "待确认", failed: "未完成" } as const;

export default function OperationProgressDialog({ open, active, title, description, steps, percent, error, details, showBotOrbit = false, onClose }: {
  open: boolean; active: boolean; title: string; description: string; steps: OperationStep[];
  percent?: number; error?: string; details?: ReactNode; showBotOrbit?: boolean; onClose: () => void;
}) {
  const progress = taskProgressPercent(percent);
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !active) onClose(); }}>
      <DialogContent hideClose className="operation-progress-dialog max-w-[30rem] gap-0 p-0"
        onEscapeKeyDown={(e) => { if (active) e.preventDefault(); }}
        onPointerDownOutside={(e) => { if (active) e.preventDefault(); }}>
        <DialogHeader className="border-b px-5 py-4 pr-5">
          <DialogTitle className="flex min-w-0 items-center gap-2"><Activity className="size-5 shrink-0" aria-hidden="true" />{title}</DialogTitle>
          <DialogDescription role="status">{description}</DialogDescription>
        </DialogHeader>
        <div className="operation-progress-dialog__body space-y-4 px-5 py-4">
          {active && showBotOrbit && <div aria-hidden="true" className="operation-progress-dialog__orbit">
            <img src={brandAvatarUrl} alt="" width={54} height={54} />
          </div>}
          {active && <div>
            <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
              <span>{progress === undefined ? "任务进度" : "安装进度"}</span>
              {progress !== undefined && <span className="tabular-nums">{Math.round(progress)}%</span>}
            </div>
            <TaskProgressTrack label="任务进度" value={progress} />
          </div>}
          <ol className="operation-progress-dialog__steps">
            {steps.map(({ label, state }) => {
              const Icon = state === "done" ? Check : state === "active" ? LoaderCircle : state === "failed" || state === "uncertain" ? AlertCircle : Circle;
              return <li key={label} data-step-state={state} className="operation-progress-dialog__step">
                <span className="operation-progress-dialog__icon"><Icon size={16} aria-hidden="true" /></span>
                <span className="min-w-0 flex-1 text-sm">{label}</span>
                <Badge size="compact" variant={state === "done" ? "success" : state === "active" ? "info" : state === "failed" ? "danger" : state === "uncertain" ? "warn" : "muted"}>{stateLabels[state]}</Badge>
              </li>;
            })}
          </ol>
          {details}
          {error && <p role="alert" className="text-sm text-muted-foreground break-words">{error}</p>}
        </div>
        {!active && <div className="flex justify-end border-t px-5 py-3"><Button type="button" size="sm" onClick={onClose}>关闭</Button></div>}
      </DialogContent>
    </Dialog>
  );
}
