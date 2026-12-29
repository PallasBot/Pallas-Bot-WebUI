import { useSyncExternalStore } from "react";
import OperationProgressDialog, { type OperationStep } from "@/components/OperationProgressDialog";
import {
  botRestartInProgress,
  getBotRestartSession,
  resetBotRestartSession,
  subscribeBotRestartSession,
} from "@/state/botRestartSession";

export default function BotRestartProgressDialog() {
  const session = useSyncExternalStore(subscribeBotRestartSession, getBotRestartSession, getBotRestartSession);
  const active = botRestartInProgress(session);
  const online = session.phase === "online";
  const timedOut = session.phase === "timeout";
  const failed = session.phase === "failed";
  const submitted = session.phase !== "idle" && !failed;
  const waitingLabel = session.phase === "idle" ? "正在发送重启指令"
    : session.phase === "disconnecting" ? "连接暂未恢复，正在等待 Bot 上线"
    : session.phase === "reconnecting" ? "正在确认 Bot 恢复在线" : "已提交重启指令，等待 Bot 重新连接";
  const steps: OperationStep[] = [
    { label: "提交重启指令", state: submitted ? "done" : failed ? "failed" : "active" },
    { label: "等待 Bot 重新连接", state: online ? "done" : timedOut ? "uncertain" : submitted ? "active" : "pending" },
    { label: "确认恢复在线", state: online ? "done" : "pending" },
  ];
  return <OperationProgressDialog open={session.open} active={active} steps={steps} showBotOrbit
    title={online ? "Bot 已恢复在线" : timedOut ? "暂未确认 Bot 在线" : failed ? "重启 Bot 失败" : "正在重启 Bot"}
    description={active ? waitingLabel : online ? "可以继续使用控制台" : "请检查 Bot 日志和进程状态"}
    error={session.err || undefined} onClose={resetBotRestartSession} />;
}
