import type { ReactNode } from "react";
import { ChevronDown, Eye, ListChecks, MessageCircle, Pencil, Plus, ScrollText, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { TASK_ROUTE_META, type RoutableTask } from "@/utils/llmTierRouting";
import type { TaskRoutingOverviewRow } from "@/utils/llmRoutingOverview";

const COMMON = {
  llm_chat: { label: "对话回复", description: "回复 @ 牛牛和聊天命令。", icon: MessageCircle },
  turn_decision: { label: "回复决策", description: "决定该回复、跳过，还是调用工具。", icon: ListChecks },
  sticker_vision: { label: "看图与选图", description: "理解聊天里的图片，也用于选表情。", icon: Eye },
  memory_session_summary: { label: "会话摘要", description: "把较长的对话整理成摘要。", icon: ScrollText },
} as const;

const order = Object.keys(COMMON) as Array<keyof typeof COMMON>;
const scopes = { high: "高档", low: "低档", vision: "独立配置" } as const;

function AssignmentCard({
  row,
  renderEditor,
}: {
  row: TaskRoutingOverviewRow;
  renderEditor: (task: RoutableTask) => ReactNode;
}) {
  const meta = TASK_ROUTE_META[row.task];
  const displayed = COMMON[row.task as keyof typeof COMMON];
  const title = displayed?.label || meta.title;
  const description = displayed?.description || meta.description;
  const Icon = displayed?.icon || Sparkles;
  const [preferred, ...backups] = row.candidates;
  const explicit = preferred?.source === "任务主线路";
  const action = explicit ? "调整模型" : "指定模型";
  const status = row.skippedPrimary
    ? "主线路不可用"
    : explicit
      ? "已指定"
      : preferred
        ? "使用备用或默认线路"
        : "未分配";

  return (
    <Card className="panel ui-card--glass llm-assignment-card" data-missing-route={!preferred}>
      <div className="llm-assignment-card__heading">
        <Icon className="llm-assignment-card__icon size-4 shrink-0" aria-hidden />
        <div className="min-w-0">
          <h4 className="text-sm font-semibold">{title}</h4>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
        </div>
      </div>
      <div className="llm-assignment-card__route">
        <div className="flex flex-wrap items-center gap-1.5">
          {row.skippedPrimary || !preferred ? <Badge variant="warn">{status}</Badge> : <span className="text-xs font-medium text-muted-foreground">{status}</span>}
          <span className="text-xs text-muted-foreground" aria-hidden>·</span>
          <span className="text-xs text-muted-foreground">{scopes[meta.kind]}</span>
        </div>
        {preferred ? (
          <>
            <p className="mt-2 break-all font-medium" title={preferred.model}>{preferred.model}</p>
            <p className="mt-0.5 break-all text-xs text-muted-foreground">{preferred.providerId}{!explicit ? ` · ${preferred.source}` : ""}</p>
          </>
        ) : <p className="mt-2 text-xs text-muted-foreground">为这项任务选一个模型。</p>}
        {row.skippedPrimary ? <p className="mt-1 break-all text-xs text-muted-foreground">已跳过 {row.assignedProvider}</p> : null}
      </div>
      <div className="llm-assignment-card__footer">
        {backups.length ? (
          <details className="llm-assignment-card__fallback">
            <summary className="cursor-pointer text-xs text-muted-foreground">备用 {backups.length} 个</summary>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-xs">
              {backups.map(({ providerId, model, source }) => (
                <li key={JSON.stringify([providerId, model])} className="break-all">
                  <span>{model}</span><span className="block text-muted-foreground">{providerId} · {source}</span>
                </li>
              ))}
            </ol>
          </details>
        ) : <span className="text-xs text-muted-foreground">没有备用模型</span>}
        <Dialog>
          <DialogTrigger asChild>
            <Button type="button" size="sm" variant={explicit ? "ghost" : "outline"} icon={explicit ? Pencil : Plus} aria-label={`${action}：${title}`}>
              {action}
            </Button>
          </DialogTrigger>
          <DialogContent className="llm-assignment-dialog">
            <DialogHeader>
              <DialogTitle>{action}：{title}</DialogTitle>
              <DialogDescription>{description} 这里修改的是草稿。返回后点「保存任务编排」才会生效。</DialogDescription>
            </DialogHeader>
            <div className="min-h-0 overflow-y-auto px-0.5 py-1">
              {renderEditor(row.task)}
            </div>
            <DialogFooter>
              <DialogClose asChild><Button type="button">返回分工</Button></DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </Card>
  );
}

export default function TaskRoutingOverview({
  rows,
  draft,
  renderEditor,
}: {
  rows: TaskRoutingOverviewRow[];
  draft: boolean;
  renderEditor: (task: RoutableTask) => ReactNode;
}) {
  const common = order.flatMap((task) => rows.filter((row) => row.task === task));
  const advanced = rows.filter((row) => !order.some((task) => task === row.task));
  return (
    <section aria-label="任务分工" className="llm-assignment-board">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div>
          <h3 className="text-base font-semibold">常用任务</h3>
          <p className="mt-1 text-xs text-muted-foreground">根据{draft ? "当前草稿" : "已保存的配置"}预览首选和备用模型，不是实际调用记录。</p>
        </div>
        {draft ? <Badge variant="warn">未保存</Badge> : null}
      </div>
      <div className="llm-assignment-board__grid" aria-label="常用任务">
        {common.map((row) => <AssignmentCard key={row.task} row={row} renderEditor={renderEditor} />)}
      </div>
      {advanced.length ? (
        <details className="llm-assignment-board__advanced">
          <summary className="llm-assignment-board__advanced-toggle">
            <span className="font-medium">其他任务</span>
            <span className="text-xs text-muted-foreground">{advanced.length} 项 · 记忆、群情感等</span>
            <ChevronDown className="llm-assignment-board__chevron ml-auto size-4 text-muted-foreground" aria-hidden />
          </summary>
          <div className="llm-assignment-board__grid llm-assignment-board__advanced-grid">
            {advanced.map((row) => <AssignmentCard key={row.task} row={row} renderEditor={renderEditor} />)}
          </div>
        </details>
      ) : null}
    </section>
  );
}
