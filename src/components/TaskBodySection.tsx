import { useEffect, useState } from "react";
import QuickFilterAction from "@/components/QuickFilterAction";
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
    : "本次没有可显示的正文。可能只提交了图片、当时未开启记录，或正文已被清理。";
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
      {submittedAt != null && previewDeadline != null && Date.now() < previewDeadline && !!body.references?.length && (
        <section aria-label="角色参考图" className="space-y-2">
          <h5 className="text-xs font-medium">角色参考图 · 最后一次网关请求</h5>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {body.references.map(({ name, thumbnail }, index) => {
              if (!thumbnail.startsWith("data:image/webp;base64,")) return null;
              const label = `参考图 ${index + 1} · ${name}`;
              return <figure key={label} className="min-w-0">
                <img src={thumbnail} alt={label} className="h-40 w-full rounded-pallas-md bg-muted/45 object-contain p-1" />
                <figcaption className="mt-1 text-center text-xs [overflow-wrap:anywhere]">{label}</figcaption>
              </figure>;
            })}
          </div>
        </section>
      )}
      {submittedAt != null && <p className="text-xs text-muted-foreground">长文本会截断，用户图片和头像不留预览。正文最晚保留至 {new Date(body.expires_at * 1000).toLocaleString()}，关闭记录或达到容量上限时可能提前清理。</p>}
    </> : <p className="text-xs text-muted-foreground">
      {setting.isError ? "正文诊断暂不可用" : !setting.data ? "读取正文记录状态…" : enabled
        ? missing : "正文记录已关闭，开启后仅记录新任务"}
    </p>}
    {filterScope && (!visible || (!body.input_text && !body.output_text)) && <QuickFilterAction sourceText="" {...filterScope} />}
  </section>;
}
