import { BotGitUpdateFailureDetails, type BotGitUpdateFailure } from "@/components/BotGitUpdateFailure";
import OperationProgressDialog, { type OperationStep, type OperationStepState } from "@/components/OperationProgressDialog";
import type { UpdateApplyCompletePayload } from "@/utils/updateApplyJobStream";

export type BotUpdateProgress = {
  stage: "submitting" | "installing" | "restarting" | "verifying";
  outcome?: "done" | "failed" | "uncertain";
  restart?: boolean;
  message: string;
  percent?: number;
  tag?: string;
  gitFailure?: BotGitUpdateFailure;
};

export function updateProgressEvent(previous: BotUpdateProgress, event: { phase: string; message: string; percent: number }): BotUpdateProgress {
  const stage = event.phase === "restarting" || event.phase === "verifying" ? event.phase : event.phase === "recovering" ? previous.stage : "installing";
  return { ...previous, stage, restart: stage === "restarting" || stage === "verifying" ? true : previous.restart,
    message: event.message || previous.message,
    percent: stage === "installing" && event.phase !== "recovering" && event.percent > 0 ? event.percent : undefined };
}

export function completedBotUpdate(previous: BotUpdateProgress, done: UpdateApplyCompletePayload): BotUpdateProgress {
  const result = done.result;
  if (result?.activation === "online") return { ...previous, stage: "verifying", restart: true, outcome: "done", message: result.message || "已确认新版上线", tag: result.tag };
  if (previous.restart || result?.activation === "not_scheduled") return {
    ...previous, stage: "restarting", restart: true, outcome: "uncertain", message: "文件已更新，未确认重启安排；请检查进程状态后手动重启",
  };
  return { ...previous, stage: "installing", outcome: "done", message: result?.message || done.message || "文件已更新，请手动重启 Bot" };
}

export default function BotUpdateProgressDialog({ progress, onClose }: { progress: BotUpdateProgress | null; onClose: () => void }) {
  if (!progress) return null;
  const { stage, outcome, restart, message, percent, gitFailure } = progress;
  const labels = ["提交更新任务", "应用更新", ...(restart ? ["等待 Bot 重新连接", "核对运行版本"] : [])];
  const index = ["submitting", "installing", "restarting", "verifying"].indexOf(stage);
  const steps: OperationStep[] = labels.map((label, i) => {
    const state: OperationStepState = outcome === "done" || i < index ? "done"
      : i > index ? "pending" : outcome === "failed" ? "failed" : outcome === "uncertain" ? "uncertain" : "active";
    return { label, state };
  });
  return <OperationProgressDialog open active={!outcome} steps={steps} percent={percent} showBotOrbit={stage === "restarting" || stage === "verifying"}
    title={gitFailure?.title ?? (outcome === "done" ? restart ? "Bot 更新完成" : "Bot 文件已更新"
      : outcome === "failed" ? "Bot 更新未完成" : outcome === "uncertain" ? "Bot 更新状态待确认" : restart ? "正在更新并重启 Bot" : "正在更新 Bot")}
    description={gitFailure?.guidance ?? message}
    details={gitFailure ? <BotGitUpdateFailureDetails failure={gitFailure} /> : undefined}
    onClose={onClose} />;
}
