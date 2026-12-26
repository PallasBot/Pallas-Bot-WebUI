import { formatLocalDateTime } from "@/utils/localDateTime";
import { useIsFetching, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, ChevronDown, RefreshCw, Smile } from "lucide-react";
import { fetchLlmStickerLabelOverview, postLlmStickerLabelManage } from "@/api/console";
import { axiosErrorDetail } from "@/api/http";
import type { LlmStickerLabelManageRequest, LlmStickerLabelOverviewData } from "@/api/pallasTypes";
import PageMasthead from "@/components/PageMasthead";
import StateBlock from "@/components/StateBlock";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import "@/styles/event-timeline.css";
import StickerLabelGallery, { stickerGalleryQueryKey } from "./StickerLabelGallery";
import { pushConsoleToast } from "@/utils/consoleToast";

const labelQueryKey = ["llm-sticker-label-overview"] as const;

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function fmtInt(value: unknown): string {
  return value == null ? "—" : num(value).toLocaleString();
}

function fmtTime(unix: unknown): string {
  const value = num(unix);
  return value > 0 ? formatLocalDateTime(new Date(value * 1000)) : "—";
}

function Kv({ label, title, children }: { label: string; title?: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-2 text-sm" title={title}>
      <span className="text-muted-foreground">{label}</span>
      <span className="shrink-0 tabular-nums">{children}</span>
    </div>
  );
}

type QueueAction = Exclude<LlmStickerLabelManageRequest, { action: "clear" }>;

function StickerLabelCard({
  data,
  busy,
  onManage,
}: {
  data: LlmStickerLabelOverviewData;
  busy: boolean;
  onManage: (action: QueueAction) => void;
}) {
  const labels = data.labels;
  const jobs = data.jobs;
  const total = num(labels.total);
  const sticker = num(labels.sticker);
  const notSticker = num(labels.not_sticker);
  const denom = sticker + notSticker;
  const stickerPct = denom > 0 ? Math.round((sticker / denom) * 100) : 0;
  const vision = data.vision;
  return (
    <details className="group text-sm">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-5 gap-y-2 tabular-nums [&::-webkit-details-marker]:hidden">
        <span className="flex items-baseline gap-2">已标注 <strong className="text-lg">{fmtInt(total)}</strong></span>
        <span className={num(labels.low_confidence) ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground"}>低置信 {fmtInt(labels.low_confidence)}</span>
        <span className="text-muted-foreground">待处理 {fmtInt(jobs.pending)}</span>
        <span className={num(jobs.failed) ? "text-destructive" : "text-muted-foreground"}>失败 {fmtInt(jobs.failed)}</span>
        {data.label_circuit_open && <Badge variant="warn">标注异常，已暂时停止</Badge>}
        {data.lazy_labels_paused && <Badge variant="pending">按需标注已暂停</Badge>}
        <span className="ml-auto inline-flex items-center gap-1 text-sm font-medium">
          统计与管理<ChevronDown aria-hidden className="size-4 group-open:rotate-180" />
        </span>
      </summary>
      <div className="mt-3 space-y-3 border-t pt-3">
        <div className="grid gap-x-6 gap-y-3 md:grid-cols-3">
          <div className="space-y-1">
            <div className="text-xs font-medium text-muted-foreground">{denom > 0 ? `表情占 ${stickerPct}%` : "暂无分类数据"}</div>
            <Kv label="表情">{fmtInt(sticker)}</Kv>
            <Kv label="非表情">{fmtInt(notSticker)}</Kv>
            <Kv label="使用当前规则">{fmtInt(labels.current_version)} 条</Kv>
          </div>
          <div className="space-y-1">
            <div className="text-xs font-medium text-muted-foreground">今日表情选取</div>
            {vision ? <>
              <Kv label="视觉模型调用" title="按尝试调用模型的任务计数，重试只算一次">{fmtInt(vision.requests)} 次</Kv>
              <Kv label="成功选中">{fmtInt(vision.selected)} 次</Kv>
            </> : <p className="text-xs text-muted-foreground">当前后端暂未提供选取明细</p>}
            <Kv label="成功发送">{fmtInt(data.send_hits)} 次</Kv>
          </div>
          {vision && <div className="space-y-1">
            <div className="text-xs font-medium text-muted-foreground">今日未选中</div>
            <Kv label="未匹配">{fmtInt(vision.no_match)} 次</Kv>
            <Kv label="跳过选取">{fmtInt(vision.skipped)} 次</Kv>
            <Kv label="选取失败">{fmtInt(vision.failed)} 次</Kv>
          </div>}
        </div>
      <p className="text-xs text-muted-foreground">今日数据仅统计最近 500 个选图任务</p>
      <p className="text-xs text-muted-foreground">重新排队或暂停会影响所有 Bot，已有标签保留</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" icon={RefreshCw} iconMotion="spin" disabled={busy} onClick={() => onManage({ action: "requeue" })}>
          过期标签重新排队
        </Button>
        <Button size="sm" variant={data.lazy_labels_paused ? "default" : "outline"} icon={Ban} disabled={busy} onClick={() => onManage({ action: "pause", paused: !data.lazy_labels_paused })}>
          {data.lazy_labels_paused ? "恢复按需标注" : "暂停按需标注"}
        </Button>
      </div>
      {jobs.recent_errors?.length ? (
        <details className="border-t pt-3 text-sm">
          <summary className="cursor-pointer select-none">最近失败：{jobs.recent_errors.length} 条</summary>
          <ol className="event-timeline mt-3">
            {jobs.recent_errors.map((error) => (
              <li key={error.job_id} data-tone="error">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="event-tag">{error.state === "failed" ? "失败" : error.state}</span>
                  <span className="min-w-0 truncate" title={error.job_id}>{error.job_id}</span>
                  <span className="ml-auto tabular-nums">{fmtTime(error.created_at)}</span>
                </div>
                <p className="mt-1 break-words">{error.error}</p>
              </li>
            ))}
          </ol>
        </details>
      ) : null}
      </div>
    </details>
  );
}

export default function AiStickerLabelsPage() {
  const client = useQueryClient();
  const overview = useQuery({ queryKey: labelQueryKey, queryFn: fetchLlmStickerLabelOverview });
  const galleryFetching = useIsFetching({ queryKey: stickerGalleryQueryKey }) > 0;
  const refreshing = overview.isFetching || galleryFetching;
  const manage = useMutation({
    mutationFn: (action: QueueAction) => postLlmStickerLabelManage(action),
    onSuccess: async (_data, variables) => {
      pushConsoleToast(variables.action === "requeue" ? "已提交过期标签处理" : variables.paused ? "已暂停按需标注" : "已恢复按需标注", "ok");
      await client.invalidateQueries({ queryKey: labelQueryKey });
    },
    onError: (error) => pushConsoleToast(axiosErrorDetail(error), "err"),
  });

  return (
    <div className="console-hub-page w-full page-viewport">
      <PageMasthead
        showNavIcon={false}
        responsiveActions
        hideLeadOnNarrow={false}
        title={<><Smile className="size-[1.1em] shrink-0" aria-hidden />表情标注</>}
        description="标注由所有 Bot 和群共用"
        actions={<Button variant="outline" size="sm" icon={RefreshCw} iconMotion="spin"
          iconBusy={refreshing} disabled={refreshing || manage.isPending} onClick={() => void Promise.all([
            overview.refetch(),
            client.invalidateQueries({ queryKey: stickerGalleryQueryKey }),
          ])}>刷新</Button>}
      />
      <div className="page-viewport__body">
        <Card className="px-4 py-3 shadow-none" aria-label="标注概览">
          {overview.isRefetchError && overview.data ? <p role="alert" className="mb-2 text-sm text-destructive">刷新失败，仍显示上次标注统计</p> : null}
          <StateBlock loading={overview.isLoading} error={overview.data ? undefined : overview.error} empty={!overview.data}
            emptyText="暂无标注数据">
            {overview.data ? <StickerLabelCard data={overview.data} busy={manage.isPending || overview.isError}
              onManage={(action) => manage.mutate(action)} /> : null}
          </StateBlock>
        </Card>
        <StickerLabelGallery />
      </div>
    </div>
  );
}
