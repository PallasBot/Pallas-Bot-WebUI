import { useIsFetching, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, RefreshCw, Smile } from "lucide-react";
import { fetchLlmStickerLabelOverview, postLlmStickerLabelManage } from "@/api/console";
import { axiosErrorDetail } from "@/api/http";
import type { LlmStickerLabelManageRequest, LlmStickerLabelOverviewData } from "@/api/pallasTypes";
import PageMasthead from "@/components/PageMasthead";
import StateBlock from "@/components/StateBlock";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
  return value > 0 ? new Date(value * 1000).toLocaleString() : "—";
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
  const vlmAvoid = num(data.vlm_refine_avoided);
  const vlmActual = num(data.vlm_refine_actual);
  const vlmDenom = vlmAvoid + vlmActual;
  const vlmAvoidPct = vlmDenom > 0 ? Math.round((vlmAvoid / vlmDenom) * 100) : 0;
  const hasIssue =
    num(labels.low_confidence) > 0 || num(jobs.pending) > 0 || num(jobs.failed) > 0 || data.label_circuit_open;

  return (
    <div className="space-y-3">
      <div className="space-y-3 rounded-pallas-md border px-3 py-3 sm:px-4">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-xl font-semibold leading-none tabular-nums">{fmtInt(total)}</span>
          <span className="text-sm text-muted-foreground">已标注</span>
          <span className="ml-auto text-sm text-muted-foreground tabular-nums">{denom > 0 ? `表情占 ${stickerPct}%` : "暂无分类数据"}</span>
        </div>
        <div className="flex h-1.5 overflow-hidden rounded-full bg-pallas-muted" aria-hidden="true">
          <div className="bg-primary" style={{ width: `${stickerPct}%` }} />
          <div className="bg-muted-foreground/40" style={{ width: `${Math.max(100 - stickerPct, 0)}%` }} />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground">表情 {fmtInt(sticker)}</span>
          <span className="text-xs text-muted-foreground">非表情 {fmtInt(notSticker)}</span>
          {num(labels.low_confidence) > 0 ? <Badge variant="warn">低置信 {fmtInt(labels.low_confidence)}</Badge> : null}
          {num(jobs.pending) > 0 ? <Badge variant="pending">待处理 {fmtInt(jobs.pending)}</Badge> : null}
          {num(jobs.failed) > 0 ? <Badge variant="destructive">失败 {fmtInt(jobs.failed)}</Badge> : null}
          {data.label_circuit_open ? <Badge variant="warn">标注异常，已暂时停止</Badge> : null}
          {data.lazy_labels_paused ? <span className="text-xs text-muted-foreground">按需标注已暂停</span> : null}
          {!hasIssue ? <span className="text-xs text-muted-foreground">无低置信、待处理与失败任务</span> : null}
        </div>
      </div>
      <details className="rounded-pallas-md border px-3 py-2 text-sm">
        <summary className="cursor-pointer select-none text-muted-foreground">详细统计</summary>
        <div className="mt-2 grid gap-x-5 gap-y-3 sm:grid-cols-3">
          <div className="space-y-1">
            <div className="text-xs font-medium text-muted-foreground">标注质量</div>
            <Kv label="低置信" title="置信度较低、可能需要复核的标签">{fmtInt(labels.low_confidence)}</Kv>
            <Kv label="标签版本" title="每次全量重排后递增">v{fmtInt(labels.current_version)}</Kv>
          </div>
          <div className="space-y-1">
            <div className="text-xs font-medium text-muted-foreground">发送表现</div>
            <Kv label="发送命中" title="带表情标签发送的命中次数">{fmtInt(data.send_hits)}</Kv>
          </div>
          <div className="space-y-1">
            <div className="text-xs font-medium text-muted-foreground">视觉精修</div>
            <Kv label="避免 / 实际" title="避免 = 本地直接判定，未调用视觉模型；实际 = 真实调用次数">
              {`${fmtInt(vlmAvoid)} / ${fmtInt(vlmActual)}`}
            </Kv>
            {vlmDenom > 0 ? (
              <>
                <div className="flex h-1.5 overflow-hidden rounded-full bg-pallas-muted" aria-hidden="true">
                  <div className="bg-primary" style={{ width: `${vlmAvoidPct}%` }} />
                  <div className="bg-muted-foreground/40" style={{ width: `${100 - vlmAvoidPct}%` }} />
                </div>
                <p className="text-xs text-muted-foreground">避免率 {vlmAvoidPct}%</p>
              </>
            ) : null}
          </div>
        </div>
      </details>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" icon={RefreshCw} iconMotion="spin" disabled={busy} onClick={() => onManage({ action: "requeue" })}>
          全局重新排队过期标签
        </Button>
        <Button size="sm" variant={data.lazy_labels_paused ? "default" : "outline"} icon={Ban} disabled={busy} onClick={() => onManage({ action: "pause", paused: !data.lazy_labels_paused })}>
          {data.lazy_labels_paused ? "恢复按需标注" : "暂停按需标注"}
        </Button>
      </div>
      {jobs.recent_errors?.length ? (
        <details className="rounded-pallas-md border border-destructive/30 px-3 py-2 text-sm">
          <summary className="cursor-pointer select-none text-destructive">最近失败：{jobs.recent_errors.length} 条</summary>
          <div className="mt-2 space-y-1.5">
            {jobs.recent_errors.slice(0, 3).map((error) => (
              <div key={error.job_id} className="rounded-pallas-md bg-pallas-muted/30 px-2.5 py-1.5">
                <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                  <span className="min-w-0 truncate">{error.job_id}</span>
                  <span className="shrink-0 tabular-nums">{fmtTime(error.created_at)}</span>
                </div>
                <p className="mt-0.5 break-words text-destructive">{error.error}</p>
                <p className="text-xs text-muted-foreground">状态：{error.state}</p>
              </div>
            ))}
          </div>
        </details>
      ) : null}
    </div>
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
        description="识别结果与标注进度，标注全局共用"
        actions={<Button variant="outline" size="sm" icon={RefreshCw} iconMotion="spin"
          iconBusy={refreshing} disabled={refreshing || manage.isPending} onClick={() => void Promise.all([
            overview.refetch(),
            client.invalidateQueries({ queryKey: stickerGalleryQueryKey }),
          ])}>刷新</Button>}
      />
      <div className="page-viewport__body">
      <StickerLabelGallery />
      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="text-base">标注概览</CardTitle>
          <CardDescription>全局标注队列；重新排队或暂停影响所有 Bot，已有标签保留</CardDescription>
        </CardHeader>
        <CardContent>
          {overview.isRefetchError && overview.data ? <p role="alert" className="mb-2 text-sm text-destructive">刷新失败，仍显示上次标注统计</p> : null}
          <StateBlock loading={overview.isLoading} error={overview.data ? undefined : overview.error} empty={!overview.data}
            emptyText="暂无标注数据">
            {overview.data ? <StickerLabelCard data={overview.data} busy={manage.isPending || overview.isError}
              onManage={(action) => manage.mutate(action)} /> : null}
          </StateBlock>
        </CardContent>
      </Card>
      </div>
    </div>
  );
}
