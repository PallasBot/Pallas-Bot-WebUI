import { useState, type ReactNode } from "react";
import { ChevronDown, Eye, ListChecks, MessageCircle, Pencil, Plus, Save, ScrollText, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { TASK_ROUTE_META, type RoutableTask } from "@/utils/llmTierRouting";
import type { TaskRoutingOverviewRow } from "@/utils/llmRoutingOverview";

const COMMON = {
  llm_chat: { label: "对话回复", description: "回复 @ 牛牛和聊天命令", icon: MessageCircle },
  turn_decision: { label: "回复决策", description: "配置主用或备用模型即启用；全部留空时由规则判断", icon: ListChecks },
  sticker_vision: { label: "看图与选图", description: "理解聊天里的图片，也用于选表情", icon: Eye },
  memory_session_summary: { label: "会话摘要", description: "把较长的对话整理成摘要", icon: ScrollText },
} as const;

const order = Object.keys(COMMON) as Array<keyof typeof COMMON>;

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
          <h4 className="text-sm font-semibold">{title}</h4>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
        </div>
      </div>
      <div className="space-y-1">
        {(row.skippedPrimary || !preferred) && (
          <Badge variant={optionalDecision && !preferred ? "secondary" : "warn"}>{optionalDecision && !preferred ? "规则判断" : row.skippedPrimary ? "主线路不可用" : "未分配"}</Badge>
        )}
        {preferred ? (
          <>
            <p className="break-all text-sm font-medium" title={preferred.model}>{preferred.model}</p>
            <p className="break-all text-xs text-muted-foreground">{preferred.providerId}{!explicit ? ` · ${preferred.source}` : ""}</p>
          </>
        ) : <p className="mt-2 text-xs text-muted-foreground">{optionalDecision ? "不额外调用模型" : "为这项任务选一个模型"}</p>}
        {row.skippedPrimary ? <p className="mt-1 break-all text-xs text-muted-foreground">已跳过 {row.assignedProvider}</p> : null}
      </div>
      <div className="llm-assignment-row__footer">
        {backups.length ? (
          <details className="llm-assignment-row__fallback">
            <summary className="cursor-pointer text-xs text-muted-foreground">备用 {backups.length} 个</summary>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-xs">
              {backups.map(({ providerId, model, source }) => (
                <li key={JSON.stringify([providerId, model])} className="break-all">
                  <span>{model}</span><span className="block text-muted-foreground">{providerId} · {source}</span>
                </li>
              ))}
            </ol>
          </details>
        ) : <span className="text-xs text-muted-foreground">无备用</span>}
        <Dialog open={open} onOpenChange={(next) => { if (!saving) { setOpen(next); setSaveFailed(false); } }}>
          <DialogTrigger asChild>
            <Button type="button" size="sm" variant={explicit ? "ghost" : "outline"} icon={explicit ? Pencil : Plus} aria-label={`${action}：${title}`}>
              {action}
            </Button>
          </DialogTrigger>
          <DialogContent className="llm-assignment-dialog" hideClose={saving}>
            <DialogHeader>
              <DialogTitle>{action}：{title}</DialogTitle>
              <DialogDescription>{description}。保存当前任务编排的更改后生效。</DialogDescription>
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
