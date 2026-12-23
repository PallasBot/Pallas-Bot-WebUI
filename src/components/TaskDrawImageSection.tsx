import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { isTaskBodyVisible, useTaskBodySetting, type TaskBody } from "@/api/taskBodyApi";
import { taskDrawImageUrl } from "@/api/drawArchiveApi";
import DrawImagePreview from "@/components/DrawImagePreview";
import { Button } from "@/components/ui/button";

export default function TaskDrawImageSection({ requestId, botId, groupId, body, available }: {
  requestId: string; botId: number; groupId: number; body?: TaskBody | null; available?: boolean;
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
  if (!available || !isTaskBodyVisible(body, enabled)) return null;
  const original = taskDrawImageUrl(requestId, botId, groupId);
  const download = taskDrawImageUrl(requestId, botId, groupId, { download: true });
  return <section aria-label="绘图结果" className="space-y-2 border-t border-[var(--surface-divider)] pt-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="text-xs font-medium text-muted-foreground">绘图结果</h4>
      <Button asChild variant="ghost" size="sm"><a href={download} download><Download className="size-4" aria-hidden />下载</a></Button>
    </div>
    <DrawImagePreview key={original} label="任务生成图片" original={original} download={download}
      thumbnail={taskDrawImageUrl(requestId, botId, groupId, { thumbnail: true })}
      previewClassName="h-56 max-w-full sm:max-w-96" />
    <p className="text-xs text-muted-foreground">仅在正文诊断有效期间展示；清理后的图片不可恢复</p>
  </section>;
}
