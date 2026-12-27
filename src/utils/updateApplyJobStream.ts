/** 监听 Bot / WebUI 更新任务，SSE 断开时读取原任务快照。 */

import { fetchUpdateApplyJob } from "@/api/consoleApi";
import { fetchHealth } from "@/api/health";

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
    previous_boot_id?: string;
    target_commit?: string;
    restart_at?: number;
    activation?: string;
    recovery_ref?: string;
    tick?: {
      result?: string;
      reason?: string;
      error?: string;
      targets?: Record<string, { result?: string; error?: string; reason?: string; tag?: string }>;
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
    let offlineSince = 0;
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
    const endTask = (payload: UpdateApplyCompletePayload, failure = "") => {
      if (settled) return;
      clearActiveJob("update-apply", id);
      if (failure || payload.phase === "failed") {
        finish(new InstallJobFailedError(failure || payload.error || payload.message || "更新失败", payload.result));
      } else {
        finish(undefined, payload);
      }
    };
    const complete = (payload: UpdateApplyCompletePayload) => {
      closeStream();
      const result = payload.result;
      if (!result?.restart_scheduled) {
        endTask(payload);
        return;
      }
      if (!result.previous_boot_id) {
        result.activation = "unconfirmed";
        endTask(payload, "已安排重启，当前后端未提供启动标识，请手动确认版本");
        return;
      }
      if (result.activation === "online") {
        result.message = `Bot 已确认上线${result.tag ? ` · ${result.tag}` : ""}`;
        endTask(payload);
        return;
      }
      const deadline = (result.restart_at ? Math.min(result.restart_at * 1000, Date.now()) : Date.now()) + 180_000;
      const probe = async () => {
        if (settled) return;
        if (result.activation === "failed") return endTask(payload, "重启进程已退出，请检查启动日志");
        if (result.activation === "mismatch") return endTask(payload, "重启后版本不符，请检查更新记录");
        if (result.activation === "timeout" || Date.now() >= deadline) {
          result.activation = "timeout";
          return endTask(payload, "重启超时，未确认新版上线，请检查进程日志");
        }
        onProgress?.({ percent: 0, phase: "restarting", message: "已安装，等待新进程上线并核对版本…" });
        const health = await fetchHealth({ probe: true }).catch(() => null);
        if (settled) return;
        if (health?.restart_failed && health.boot_id === result.previous_boot_id) {
          result.activation = "failed";
          return endTask(payload, "重启失败，请检查进程日志");
        }
        if (health?.ok && !health.restarting && health.boot_id && health.boot_id !== result.previous_boot_id) {
          onProgress?.({ percent: 0, phase: "verifying", message: "Bot 已上线，正在核对运行版本…" });
          const actual = result.target_commit ? health.pallas_commit : health.pallas_bot;
          const target = result.target_commit || result.tag;
          if (target && actual !== target) {
            result.activation = "mismatch";
            return endTask(payload, `重启后版本不符，目标 ${target}，实际 ${actual || "未知"}`);
          }
          result.activation = "online";
          result.message = `Bot 已上线，已确认运行版本 ${health.pallas_bot}`;
          return endTask(payload);
        }
        pollTimer = setTimeout(() => void probe(), 1500);
      };
      void probe();
    };
    const pollSnapshot = async () => {
      try {
        const snapshot = await fetchSnapshot(id, signal);
        if (settled) return;
        offlineSince = 0;
        if (snapshot.phase === "done" || snapshot.phase === "failed") {
          complete({ ...snapshot, type: "complete" });
          return;
        }
        report(snapshot);
      } catch {
        if (settled) return;
        offlineSince ||= Date.now();
        if (Date.now() - offlineSince >= 180_000) {
          finish(new InstallJobStreamInterruptedError("更新进度连接中断"));
          return;
        }
      }
      if (!settled) pollTimer = setTimeout(() => void pollSnapshot(), 1500);
    };
    const recover = () => {
      if (settled) return;
      closeStream();
      onProgress?.({ percent: lastPercent, message: "进度连接中断，正在恢复…", phase: "recovering" });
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
