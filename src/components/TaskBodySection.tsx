import { useEffect, useState } from "react";
import QuickFilterAction from "@/components/QuickFilterAction";
import TaskReferenceThumbnails from "@/components/TaskReferenceThumbnails";
import ConfigHelpTrigger from "@/components/config/ConfigHelpTrigger";
import { formatLocalDateTime } from "@/utils/localDateTime";
import { isTaskBodyVisible, useTaskBodySetting, type TaskBody } from "@/api/taskBodyApi";

export default function TaskBodySection({
  body,
  inputLabel = "触发消息",
  outputLabel = "实际发出的回复",
  filterScope,
  submittedAt,
  failedDraw,
  pending,
}: {
  body?: TaskBody | null;
  inputLabel?: string;
  outputLabel?: string;
  submittedAt?: number;
  failedDraw?: boolean;
  pending?: boolean;
  filterScope?: { botId: number | null; groupId: number | null };
}) {
  const setting = useTaskBodySetting();
  const enabled = setting.data?.enabled === true && !setting.isError;
  const [, refreshClock] = useState(0);
  const hours = setting.data?.retention_hours ?? 24;
  const bodyHours = failedDraw ? setting.data?.failed_draw_hours ?? hours : hours;
  const previewDeadline = body ? (body.expires_at - (bodyHours - hours) * 3600) * 1000 : undefined;
  useEffect(() => {
    if (!enabled || !body) return;
    const refresh = () => refreshClock(value => value + 1);
    const delay = body.expires_at * 1000 - Date.now();
    const timeout = delay > 0 ? window.setTimeout(refresh, delay + 10) : undefined;
    const previewDelay = previewDeadline == null ? 0 : previewDeadline - Date.now();
    const previewTimer = previewDelay > 0 && previewDelay < delay ? window.setTimeout(refresh, previewDelay + 10) : undefined;
    document.addEventListener("visibilitychange", refresh);
    return () => {
      if (previewTimer !== undefined) window.clearTimeout(previewTimer);
      if (timeout !== undefined) window.clearTimeout(timeout);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [enabled, body, previewDeadline]);
  const visible = body != null && isTaskBodyVisible(body, enabled);
  const expired = body ? body.expires_at * 1000 <= Date.now()
    : submittedAt != null && Date.now() / 1000 - submittedAt >= bodyHours * 3600;
  const missing = submittedAt == null ? "未记录正文或记录已过期"
    : pending ? "正在读取消息正文…"
    : expired ? "已超过正文保留时间，任务时间线仍可查看"
    : "本次没有可显示的正文";
  return <section aria-label="消息正文" className="space-y-2 border-t border-[var(--surface-divider)] pt-3">
    <h4 className="text-xs font-medium text-muted-foreground">消息正文</h4>
    {visible ? <>
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-2">
        <div className="min-w-0 rounded-pallas-md bg-muted/45 px-3 py-2">
          <dt className="flex flex-wrap items-center justify-between gap-1 text-xs font-medium text-muted-foreground">{inputLabel}
            {filterScope && body.input_text && <QuickFilterAction sourceText={body.input_text} {...filterScope} ariaLabel="将触发消息添加到过滤词" />}
          </dt>
          <dd className="mt-1 text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{body.input_text || "未记录可展示的文本"}</dd>
        </div>
        <div className="min-w-0 rounded-pallas-md bg-muted/45 px-3 py-2">
          <dt className="flex flex-wrap items-center justify-between gap-1 text-xs font-medium text-muted-foreground">{outputLabel}
            {filterScope && body.output_text && <QuickFilterAction sourceText={body.output_text} {...filterScope} ariaLabel="将实际回复添加到过滤词" />}
          </dt>
          <dd className="mt-1 text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{body.output_text || "未记录可展示的文本"}</dd>
        </div>
      </dl>
      {submittedAt == null && <p className="text-xs text-muted-foreground">最多保留 {hours} 小时，长文本会截断，不展示媒体内容</p>}
      {submittedAt != null && previewDeadline != null && !!body.references?.length && (
        Date.now() < previewDeadline ? <TaskReferenceThumbnails references={body.references}
          expiryLabel={previewDeadline < body.expires_at * 1000 ? formatLocalDateTime(new Date(previewDeadline), "minutes") : undefined} />
          : <p className="text-xs text-muted-foreground">角色参考图缩略图已过期</p>
      )}
      {submittedAt != null && <p className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
        正文最晚保留至 {formatLocalDateTime(new Date(body.expires_at * 1000), "minutes")}
        <ConfigHelpTrigger title="正文保留">
          <p>长文本会截断；不保留用户图片和头像的预览；仅展示末次网关请求的角色参考图缩略图</p>
          {bodyHours > hours && <p>角色参考图缩略图最长保留 {hours} 小时，画画失败正文最长 {bodyHours} 小时</p>}
          <p>关闭正文记录或达到容量上限时可能提前清理</p>
        </ConfigHelpTrigger>
      </p>}
    </> : <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
      {setting.isError ? "正文诊断暂不可用" : !setting.data ? "读取正文记录状态…" : enabled
        ? missing : "正文记录已关闭，开启后仅记录新任务"}
      {enabled && submittedAt != null && !pending && !expired && <ConfigHelpTrigger title="正文缺失">
        可能仅提交了图片、当时未开启正文记录，或正文已被清理
      </ConfigHelpTrigger>}
    </div>}
    {filterScope && (!visible || (!body.input_text && !body.output_text)) && <QuickFilterAction sourceText="" {...filterScope} />}
  </section>;
}
