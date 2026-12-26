/** 监听 Bot / WebUI 更新任务，SSE 断开时读取原任务快照。 */

import { fetchUpdateApplyJob } from "@/api/consoleApi";

import { clearActiveJob, setActiveJob } from "@/utils/activeJobSession";
import {
  InstallJobFailedError,
  InstallJobStreamCancelledError,
  InstallJobStreamInterruptedError,
} from "@/utils/installJobStream";

export type UpdateApplyProgressEvent = {
  type?: string;
  phase?: string;
  message?: string;
  error?: string;
  progress_percent?: number;
  result?: {
    tag?: string;
    version?: string;
    message?: string;
    restart_scheduled?: boolean;
    tick?: {
      result?: string;
      reason?: string;
      error?: string;
      targets?: Record<string, { result?: string; error?: string; reason?: string }>;
    };
    last_error?: string | null;
  } | null;
};

export type UpdateApplyCompletePayload = UpdateApplyProgressEvent & {
  type: "complete";
};

export function waitForUpdateApplyJob(
  jobId: string,
  openStream: (id: string) => EventSource,
  onProgress?: (progress: { percent: number; message: string; phase: string }) => void,
  meta?: Record<string, string>,
  signal?: AbortSignal,
  fetchSnapshot = fetchUpdateApplyJob,
): Promise<UpdateApplyCompletePayload> {
  const id = String(jobId || "").trim();
  if (id) setActiveJob("update-apply", id, meta);
  return new Promise((resolve, reject) => {
    let settled = false;
    let stream: EventSource | null = null;
    let pollTimer: ReturnType<typeof setTimeout> | undefined;
    let snapshotFailures = 0;
    let lastPercent = 0;
    const closeStream = () => {
      if (!stream) return;
      stream.onmessage = null;
      stream.onerror = null;
      stream.close();
      stream = null;
    };
    const report = (payload: UpdateApplyProgressEvent) => {
      lastPercent = Math.max(0, Math.min(100, Number(payload.progress_percent) || 0));
      onProgress?.({ percent: lastPercent, message: payload.message || "", phase: payload.phase || "running" });
    };
    const finish = (error?: unknown, payload?: UpdateApplyCompletePayload) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      clearTimeout(pollTimer);
      closeStream();
      if (error) reject(error);
      else resolve(payload!);
    };
    const complete = (payload: UpdateApplyCompletePayload) => {
      clearActiveJob("update-apply", id);
      if (payload.phase === "failed") {
        finish(new InstallJobFailedError(payload.error || payload.message || "更新失败", payload.result));
      } else {
        finish(undefined, payload);
      }
    };
    const pollSnapshot = async () => {
      try {
        const snapshot = await fetchSnapshot(id, signal);
        if (settled) return;
        snapshotFailures = 0;
        if (snapshot.phase === "done" || snapshot.phase === "failed") {
          complete({ ...snapshot, type: "complete" });
          return;
        }
        report(snapshot);
      } catch {
        if (settled) return;
        snapshotFailures += 1;
        if (snapshotFailures >= 5) {
          finish(new InstallJobStreamInterruptedError("更新进度连接中断"));
          return;
        }
      }
      if (!settled) pollTimer = setTimeout(() => void pollSnapshot(), 1500);
    };
    const recover = () => {
      if (settled) return;
      closeStream();
      onProgress?.({ percent: lastPercent, message: "进度连接中断，正在恢复…", phase: "running" });
      void pollSnapshot();
    };
    const onAbort = () => finish(new InstallJobStreamCancelledError());
    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener("abort", onAbort, { once: true });
    try {
      stream = openStream(id);
    } catch {
      recover();
      return;
    }
    if (settled) {
      stream.close();
      return;
    }
    stream.onmessage = (ev) => {
      if (settled || !ev.data) return;
      try {
        const payload = JSON.parse(ev.data) as UpdateApplyProgressEvent;
        if (payload.type === "progress") {
          report(payload);
        }
        if (payload.type === "complete") {
          complete(payload as UpdateApplyCompletePayload);
        }
        if (payload.type === "error") {
          clearActiveJob("update-apply", id);
          finish(new Error(payload.error || "更新任务不存在"));
        }
      } catch {
        /* ignore malformed */
      }
    };
    stream.onerror = recover;
  });
}
