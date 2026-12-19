import { useSyncExternalStore } from "react";
import "@/styles/bot-restart-dialog.css";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  botRestartInProgress,
  botRestartProgressLabel,
  getBotRestartSession,
  resetBotRestartSession,
  subscribeBotRestartSession,
} from "@/state/botRestartSession";
import { Button } from "@/components/ui/button";

/** Bot 重启进度：shadcn Dialog，标题左对齐。 */
export default function BotRestartProgressDialog() {
  const session = useSyncExternalStore(subscribeBotRestartSession, getBotRestartSession, getBotRestartSession);
  const inProgress = botRestartInProgress(session);
  const online = session.phase === "online";
  const timedOut = session.phase === "timeout";
  const title = online ? "Bot 已恢复在线" : timedOut ? "等待 Bot 恢复超时"
    : session.phase === "failed" ? "重启 Bot 失败" : "正在重启 Bot";
  const subtitle = inProgress ? botRestartProgressLabel(session) || "正在发送重启指令…"
    : online ? "可以继续使用控制台。" : "请检查 Bot 日志和进程状态，确认是否已恢复在线。";
  const percent = online ? 100 : Math.round(session.progressPercent);

  return (
    <Dialog
      open={session.open}
      onOpenChange={(next) => {
        if (!next && !inProgress) resetBotRestartSession();
      }}
    >
      <DialogContent
        hideClose
        className="bot-restart-dialog flex w-[min(420px,96vw)] max-w-[min(420px,96vw)] gap-0 overflow-hidden bg-card p-0"
        onEscapeKeyDown={(e) => {
          if (inProgress) e.preventDefault();
        }}
        onPointerDownOutside={(e) => {
          if (inProgress) e.preventDefault();
        }}
      >
        <DialogHeader className="border-b border-[color-mix(in_srgb,var(--border)_70%,transparent)] px-4 py-3 text-left">
          <DialogTitle id="bot-restart-progress-title">
            {title}
          </DialogTitle>
          <DialogDescription role="status">{subtitle}</DialogDescription>
        </DialogHeader>

        <div className="bot-restart-dialog__bd space-y-3 px-4 py-3">
          {inProgress || online ? (
            <div className="bot-restart-dialog__timeline">
              <div className="mb-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>{online ? "重启完成" : "预计进度 · 请保持页面打开"}</span>
                <span className="tabular-nums">{percent}%</span>
              </div>
              <div
                className="bot-restart-dialog__progress"
                role="progressbar"
                aria-valuenow={percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={online ? "重启进度" : "预计重启进度"}
              >
                <div
                  className="bot-restart-dialog__progress-fill"
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>
          ) : null}

          {session.err && !timedOut ? (
            <p className="alert alert--err bot-restart-dialog__err" role="alert">
              {session.err}
            </p>
          ) : null}
          {!inProgress && (
            <div className="flex justify-end">
              <Button type="button" size="sm" variant="outline" onClick={resetBotRestartSession}>关闭</Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
