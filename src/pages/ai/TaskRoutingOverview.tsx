import { useState, type ReactNode } from "react";
import { ChevronDown, Eye, ListChecks, MessageCircle, Pencil, Plus, Save, ScrollText, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { TASK_ROUTE_META, type RoutableTask } from "@/utils/llmTierRouting";
import type { RouteCandidate, TaskRoutingOverviewRow } from "@/utils/llmRoutingOverview";

const COMMON = {
  llm_chat: { label: "对话回复", description: "回复 @ 牛牛和聊天命令", icon: MessageCircle },
  turn_decision: { label: "回复决策", description: "配置主用或备用模型即启用；全部留空时由规则判断", icon: ListChecks },
  sticker_vision: { label: "看图与选图", description: "理解聊天里的图片，也用于选表情", icon: Eye },
  memory_session_summary: { label: "会话摘要", description: "把较长的对话整理成摘要", icon: ScrollText },
} as const;

const order = Object.keys(COMMON) as Array<keyof typeof COMMON>;

function RouteModel({ candidate, preferred = false }: { candidate: RouteCandidate; preferred?: boolean }) {
  const source = candidate.source === "默认服务商" ? "沿用默认"
    : candidate.source === "任务主线路" || (candidate.source === "任务备用" && !preferred) ? ""
    : candidate.source;
  return (
    <div className="llm-assignment-row__model">
      <span className="min-w-0 break-words font-mono text-sm font-medium" title={candidate.model}>{candidate.model}</span>
      <Badge variant="outline" size="compact" className="min-w-0 max-w-full" title={candidate.providerId}><span className="min-w-0 truncate">{candidate.providerId}</span></Badge>
      {source ? <span className="text-xs text-muted-foreground">{source}</span> : null}
    </div>
  );
}

function AssignmentRow({
  row,
  renderEditor, saving, canSave, onSave,
}: {
  row: TaskRoutingOverviewRow;
  renderEditor: (task: RoutableTask) => ReactNode;
  saving: boolean;
  canSave: boolean;
  onSave: () => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const meta = TASK_ROUTE_META[row.task];
  const displayed = COMMON[row.task as keyof typeof COMMON];
  const title = displayed?.label || meta.title;
  const description = displayed?.description || meta.description;
  const Icon = displayed?.icon || Sparkles;
  const [preferred, ...backups] = row.candidates;
  const explicit = preferred?.source === "任务主线路";
  const action = row.assignedProvider || explicit ? "调整模型" : "指定模型";
  const optionalDecision = row.task === "turn_decision";

  return (
    <li className="llm-assignment-row">
      <div className="llm-assignment-row__heading">
        <Icon className="llm-assignment-row__icon size-4 shrink-0" aria-hidden />
        <div className="min-w-0">
          <h4 className="llm-assignment-row__title text-sm font-semibold">{title}</h4>
          <p className="llm-assignment-row__description mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
        </div>
      </div>
      <div className="llm-assignment-row__routes">
        <div className="llm-assignment-row__route">
          <span className="text-xs text-muted-foreground">首选</span>
          <div className="min-w-0 space-y-1">
            {preferred ? <RouteModel candidate={preferred} preferred /> : (
              <Badge variant={optionalDecision ? "secondary" : "warn"}>{optionalDecision ? "规则判断" : "未分配"}</Badge>
            )}
            {row.skippedPrimary ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="warn" size="compact">主线路不可用</Badge>
                <span className="break-all text-xs text-muted-foreground">{row.assignedProvider}</span>
              </div>
            ) : null}
          </div>
        </div>
        <div className="llm-assignment-row__route">
          <span className="text-xs text-muted-foreground">备用</span>
          <div className="min-w-0 space-y-1">
            {backups.length ? <RouteModel candidate={backups[0]} /> : (
              <span className="text-xs text-muted-foreground">无备用</span>
            )}
            {backups.length > 1 ? (
              <details className="llm-assignment-row__fallback">
                <summary className="cursor-pointer text-xs text-muted-foreground">另 {backups.length - 1} 个</summary>
                <ul className="mt-1 space-y-1.5">
                  {backups.slice(1).map((candidate) => (
                    <li key={JSON.stringify([candidate.providerId, candidate.model])}><RouteModel candidate={candidate} /></li>
                  ))}
                </ul>
              </details>
            ) : null}
          </div>
        </div>
      </div>
      <div className="llm-assignment-row__footer">
        <Dialog open={open} onOpenChange={(next) => { if (!saving) { setOpen(next); setSaveFailed(false); } }}>
          <DialogTrigger asChild>
            <Button type="button" size="sm" variant="outline" icon={explicit ? Pencil : Plus} aria-label={`${action}：${title}`}>
              {action}
            </Button>
          </DialogTrigger>
          <DialogContent className="llm-assignment-dialog" hideClose={saving}>
            <DialogHeader>
              <DialogTitle>{action}：{title}</DialogTitle>
              <DialogDescription>{description}。保存当前任务编排的更改后生效</DialogDescription>
            </DialogHeader>
            <fieldset disabled={saving} className="min-h-0 overflow-y-auto px-0.5 py-1">
              {renderEditor(row.task)}
            </fieldset>
            {saveFailed ? <p role="alert" className="text-sm text-destructive">保存结果未确认，编辑内容已保留。</p> : null}
            <DialogFooter>
              <DialogClose asChild><Button type="button" variant="outline" disabled={saving}>返回列表</Button></DialogClose>
              <Button type="button" icon={Save} disabled={!canSave || saving} onClick={async () => {
                setSaveFailed(false);
                if (await onSave()) setOpen(false);
                else setSaveFailed(true);
              }}>{saving ? "保存中…" : "保存"}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </li>
  );
}

export default function TaskRoutingOverview({
  rows,
  draft, saving, canSave, onSave,
  renderEditor,
}: {
  rows: TaskRoutingOverviewRow[];
  draft: boolean;
  saving: boolean;
  canSave: boolean;
  onSave: () => Promise<boolean>;
  renderEditor: (task: RoutableTask) => ReactNode;
}) {
  const common = order.flatMap((task) => rows.filter((row) => row.task === task));
  const advanced = rows.filter((row) => !order.some((task) => task === row.task));
  return (
    <section aria-label="任务分工" className="llm-assignment-board">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div>
          <h3 className="text-base font-semibold">常用任务</h3>
          <p className="mt-1 text-xs text-muted-foreground">{draft ? "草稿" : "已保存配置"} · 首选与备用模型预览</p>
        </div>
        {draft ? <Badge variant="warn">未保存</Badge> : null}
      </div>
      <ul className="llm-assignment-board__list" aria-label="常用任务">
        {common.map((row) => <AssignmentRow key={row.task} row={row} renderEditor={renderEditor} saving={saving} canSave={canSave} onSave={onSave} />)}
      </ul>
      {advanced.length ? (
        <details className="llm-assignment-board__advanced">
          <summary className="llm-assignment-board__advanced-toggle">
            <span className="font-medium">其他任务</span>
            <span className="text-xs text-muted-foreground">{advanced.length} 项 · 记忆、群情感等</span>
            <ChevronDown className="llm-assignment-board__chevron ml-auto size-4 text-muted-foreground" aria-hidden />
          </summary>
          <ul className="llm-assignment-board__list" aria-label="其他任务">
            {advanced.map((row) => <AssignmentRow key={row.task} row={row} renderEditor={renderEditor} saving={saving} canSave={canSave} onSave={onSave} />)}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
