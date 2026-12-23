import { useEffect, useState } from "react";
import { isTaskBodyVisible, useTaskBodySetting, type TaskBody } from "@/api/taskBodyApi";

export default function TaskBodySection({
  body,
  inputLabel = "触发消息",
  outputLabel = "实际发出的回复",
}: {
  body?: TaskBody | null;
  inputLabel?: string;
  outputLabel?: string;
}) {
  const setting = useTaskBodySetting();
  const enabled = setting.data?.enabled === true && !setting.isError;
  const [, refreshClock] = useState(0);
  useEffect(() => {
    if (!enabled || !body) return;
    const refresh = () => refreshClock(value => value + 1);
    const delay = body.expires_at * 1000 - Date.now();
    const timeout = delay > 0 ? window.setTimeout(refresh, delay + 10) : undefined;
    document.addEventListener("visibilitychange", refresh);
    return () => {
      if (timeout !== undefined) window.clearTimeout(timeout);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [enabled, body]);
  const visible = body != null && isTaskBodyVisible(body, enabled);
  return <section aria-label="消息正文" className="space-y-2 border-t border-[var(--surface-divider)] pt-3">
    <h4 className="text-xs font-medium text-muted-foreground">消息正文</h4>
    {visible ? <>
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-2">
        <div className="min-w-0 rounded-pallas-md bg-muted/45 px-3 py-2">
          <dt className="text-xs font-medium text-muted-foreground">{inputLabel}</dt>
          <dd className="mt-1 text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{body.input_text || "未记录可展示的文本"}</dd>
        </div>
        <div className="min-w-0 rounded-pallas-md bg-muted/45 px-3 py-2">
          <dt className="text-xs font-medium text-muted-foreground">{outputLabel}</dt>
          <dd className="mt-1 text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{body.output_text || "未记录可展示的文本"}</dd>
        </div>
      </dl>
      <p className="text-xs text-muted-foreground">仅保留 24 小时，长文本会截断，不展示媒体内容</p>
    </> : <p className="text-xs text-muted-foreground">
      {setting.isError ? "正文诊断暂不可用" : !setting.data ? "读取正文记录状态…" : enabled
        ? "未记录正文或记录已过期" : "正文记录已关闭，开启后仅记录新任务"}
    </p>}
  </section>;
}
