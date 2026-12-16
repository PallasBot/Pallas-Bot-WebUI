import { isAxiosError } from "axios";
import { FlaskConical, LoaderCircle } from "lucide-react";
import type { PromptTryData } from "@/api/console";
import CopyIconButton from "@/components/CopyIconButton";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { copyTextToClipboard } from "@/utils/clipboard";
import { pushConsoleToast } from "@/utils/consoleToast";

function trialErrorMessage(error: unknown) {
  const status = isAxiosError(error) ? error.response?.status : undefined;
  if (status === 401 || status === 403) return "当前账号无法试答。请重新登录，或确认账号有试答权限。";
  if (status === 404 || status === 405) return "当前 Bot 未提供试答接口，请核对 Bot 与控制台版本。";
  if (status === 400 || status === 422) return "试答输入未通过检查。请核对用户 QQ、模拟消息和提示词预览。";
  if (status === 429) return "请求太频繁，请稍后手动重试。";
  if (status === 502) return "模型请求失败，请检查模型配置和 Bot 运行日志。";
  if (status === 503 || status === 504 || (isAxiosError(error) && error.code === "ECONNABORTED")) {
    return "模型服务暂不可用或响应超时，请稍后手动重试。";
  }
  if (isAxiosError(error) && !error.response) return "未能连接到 Bot，请检查连接后重试。";
  return "试答没有完成，请查看 Bot 运行日志后重试。";
}

function formatElapsed(ms: number | undefined) {
  if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) return null;
  return ms >= 1000 ? `${(ms / 1000).toLocaleString("zh-CN", { maximumFractionDigits: 2 })} 秒` : `${Math.round(ms)} 毫秒`;
}

export default function PromptTrialResult({ message, recalled, outdated, pending, result, error }: {
  message: string;
  recalled: boolean;
  outdated: boolean;
  pending: boolean;
  result?: PromptTryData;
  error: unknown;
}) {
  const text = result?.text?.trim() ? result.text : "";
  const elapsed = formatElapsed(result?.elapsed_ms);
  return (
    <Card aria-label="模型试答结果" className="min-w-0">
      <CardHeader className="border-b border-pallas-border/60 p-3 sm:px-5 sm:py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-1.5 text-base"><PanelTitleIcon icon={FlaskConical} />试答结果</CardTitle>
          <span className="text-xs text-muted-foreground">未发送到群聊</span>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 p-3 sm:p-5">
        <div className="min-w-0 rounded-md border border-pallas-border/60 bg-pallas-muted/20 px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span>本次模拟消息</span>
            <span>{recalled ? "使用已召回上下文" : "仅使用固定片段"}</span>
          </div>
          <p className="mt-1 max-h-24 overflow-auto whitespace-pre-wrap break-words text-sm [overflow-wrap:anywhere]">{message}</p>
        </div>
        <div role="status" className={outdated ? "text-xs text-muted-foreground" : "sr-only"}>
          {outdated ? "输入或预览内容已更改，下方仍显示上一次试答。" : pending ? "正在等待模型回复。" : result ? text ? "试答完成。" : "模型没有返回可显示的文本。" : ""}
        </div>
        {pending ? (
          <div className="flex min-h-14 items-center gap-2 text-sm text-muted-foreground">
            <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" />正在等待模型回复…
          </div>
        ) : error != null ? (
          <div role="alert" className="rounded-md border border-destructive/30 px-3 py-2.5 text-sm">
            <p className="font-medium text-destructive">试答失败</p>
            <p className="mt-1 text-muted-foreground">{trialErrorMessage(error)}</p>
          </div>
        ) : result ? (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <span className="text-sm font-semibold">模型回复</span>
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                {result.model && <span className="min-w-0 [overflow-wrap:anywhere]">配置模型：{result.model}</span>}
                {elapsed && <span className="whitespace-nowrap tabular-nums">耗时 {elapsed}</span>}
                {text && <CopyIconButton label="复制试答结果" onClick={async () => {
                  const copied = await copyTextToClipboard(text);
                  if (!copied) pushConsoleToast("复制失败，可手动选中文字", "err");
                  return copied;
                }} />}
              </div>
            </div>
            {text ? (
              <div tabIndex={0} aria-label="模型回复正文" className="max-h-72 overflow-auto whitespace-pre-wrap rounded-md border border-pallas-border/60 px-3 py-2.5 text-sm leading-relaxed [overflow-wrap:anywhere] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{text}</div>
            ) : <p className="text-sm text-muted-foreground">模型没有返回可显示的文本。可修改消息后再试。</p>}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
