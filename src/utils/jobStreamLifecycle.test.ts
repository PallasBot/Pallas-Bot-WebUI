// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { clearActiveJob, getActiveJob } from "@/utils/activeJobSession";
import { InstallJobFailedError, InstallJobStreamCancelledError, waitForInstallJob } from "@/utils/installJobStream";
import { waitForUpdateApplyJob } from "@/utils/updateApplyJobStream";
import { fetchHealth } from "@/api/health";
vi.mock("@/api/health", () => ({ fetchHealth: vi.fn() }));
import { waitForPluginStoreJob } from "@/utils/pluginStoreJobStream";

class StubEventSource {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;
  close = vi.fn(() => { this.closed = true; });
  emit(data: string) { this.onmessage?.({ data } as MessageEvent); }
}

afterEach(() => {
  sessionStorage.clear();
  vi.useRealTimers();
});

it.each([
  ["ai-install", (id: string, open: (id: string) => EventSource, progress: () => void, signal: AbortSignal) =>
    waitForInstallJob(id, open, progress, signal)],
  ["update-apply", (id: string, open: (id: string) => EventSource, progress: () => void, signal: AbortSignal) =>
    waitForUpdateApplyJob(id, open, progress, undefined, signal)],
  ["plugin-store", (id: string, open: (id: string) => EventSource, progress: () => void, signal: AbortSignal) =>
    waitForPluginStoreJob(id, open, progress, undefined, signal)],
] as const)("cancels only the %s watcher, closes its SSE, and retains its session", async (kind, wait) => {
  const stream = new StubEventSource();
  const controller = new AbortController();
  const onProgress = vi.fn();
  const promise = wait("job-1", () => stream as unknown as EventSource, onProgress, controller.signal);
  expect(getActiveJob(kind)?.jobId).toBe("job-1");

  controller.abort();
  await expect(promise).rejects.toBeInstanceOf(InstallJobStreamCancelledError);
  expect(stream.close).toHaveBeenCalledTimes(1);
  stream.emit(JSON.stringify({ type: "complete", result: { message: "late" } }));
  expect(onProgress).not.toHaveBeenCalled();
  expect(getActiveJob(kind)?.jobId).toBe("job-1");
});

it("settles once when completion and abort race and preserves a newer job ID", async () => {
  const stream = new StubEventSource();
  const controller = new AbortController();
  const promise = waitForPluginStoreJob("older", () => stream as unknown as EventSource, undefined, undefined, controller.signal);
  const completion = expect(promise).resolves.toMatchObject({ type: "complete" });
  stream.emit(JSON.stringify({ type: "complete" }));
  controller.abort();
  await completion;
  expect(stream.close).toHaveBeenCalledTimes(1);
  expect(getActiveJob("plugin-store")).toBeNull();

  const newerStream = new StubEventSource();
  const newerController = new AbortController();
  const newer = waitForPluginStoreJob("newer", () => newerStream as unknown as EventSource, undefined, undefined, newerController.signal);
  const olderStream = new StubEventSource();
  const olderController = new AbortController();
  const older = waitForPluginStoreJob("older-2", () => olderStream as unknown as EventSource, undefined, undefined, olderController.signal);
  newerController.abort();
  await expect(newer).rejects.toBeInstanceOf(InstallJobStreamCancelledError);
  expect(getActiveJob("plugin-store")?.jobId).toBe("older-2");
  olderController.abort();
  await expect(older).rejects.toBeInstanceOf(InstallJobStreamCancelledError);
});

it("does not open a stream for an already-aborted watcher", async () => {
  const controller = new AbortController();
  controller.abort();
  const open = vi.fn();
  await expect(waitForInstallJob("job-pre-aborted", open, undefined, controller.signal)).rejects.toBeInstanceOf(
    InstallJobStreamCancelledError,
  );
  expect(open).not.toHaveBeenCalled();
  expect(getActiveJob("ai-install")?.jobId).toBe("job-pre-aborted");
  clearActiveJob("ai-install", "job-pre-aborted");
});

it("recovers the same update task after SSE disconnect and observes successful completion", async () => {
  vi.useFakeTimers();
  const stream = new StubEventSource();
  const snapshot = vi.fn()
    .mockResolvedValueOnce({ job_id: "update-1", kind: "webui", phase: "running", message: "下载中", progress_percent: 60 })
    .mockResolvedValueOnce({ job_id: "update-1", kind: "webui", phase: "done", message: "完成", progress_percent: 100 });
  const progress = vi.fn();
  const open = vi.fn(() => stream as unknown as EventSource);
  const promise = waitForUpdateApplyJob("update-1", open, progress, undefined, undefined, snapshot);
  stream.onerror?.();
  const completion = expect(promise).resolves.toMatchObject({ type: "complete", phase: "done" });
  await vi.advanceTimersByTimeAsync(1500);
  await completion;
  expect(open).toHaveBeenCalledTimes(1);
  expect(stream.close).toHaveBeenCalledTimes(1);
  expect(snapshot.mock.calls.map(([id]) => id)).toEqual(["update-1", "update-1"]);
  expect(progress).toHaveBeenCalledWith({ percent: 60, message: "下载中", phase: "running" });
  expect(getActiveJob("update-apply")).toBeNull();
});

it("keeps the task across disconnection and requires a new ready boot at the selected commit", async () => {
  vi.useFakeTimers();
  const stream = new StubEventSource();
  const health = { ok: true, nonebot2: "", console: {}, pallas_bot: "v5", boot_id: "new", pallas_commit: "abc" };
  vi.mocked(fetchHealth).mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ ...health, boot_id: "old" })
    .mockResolvedValueOnce({ ...health, ok: false })
    .mockResolvedValueOnce(health);
  const progress = vi.fn();
  const result = waitForUpdateApplyJob("restart", () => stream as unknown as EventSource, progress);
  stream.emit(JSON.stringify({ type: "complete", phase: "done", result: {
    previous_boot_id: "old", restart_scheduled: true, target_commit: "abc", tag: "v5",
  } }));
  await vi.advanceTimersByTimeAsync(10);
  expect(getActiveJob("update-apply")?.jobId).toBe("restart");
  await vi.advanceTimersByTimeAsync(6000);
  expect((await result).result).toMatchObject({ activation: "online" });
  expect(fetchHealth).toHaveBeenCalledTimes(4);
  expect(progress).toHaveBeenCalledWith(expect.objectContaining({ phase: "restarting", percent: 0 }));
  expect(progress).toHaveBeenCalledWith(expect.objectContaining({ phase: "verifying", percent: 0 }));
  expect(getActiveJob("update-apply")).toBeNull();
});

it("reports the wrong running version instead of announcing success", async () => {
  const stream = new StubEventSource();
  vi.mocked(fetchHealth).mockResolvedValueOnce({ ok: true, nonebot2: "", console: {}, boot_id: "new", pallas_bot: "v4" });
  const result = waitForUpdateApplyJob("wrong", () => stream as unknown as EventSource);
  stream.emit(JSON.stringify({ type: "complete", phase: "done", result: {
    previous_boot_id: "old", restart_scheduled: true, tag: "v5",
  } }));
  await expect(result).rejects.toMatchObject({ message: expect.stringMatching(/版本不符/), result: { activation: "mismatch" } });
});

it("expires the original restart deadline without accepting the old process", async () => {
  vi.useFakeTimers();
  const stream = new StubEventSource();
  vi.mocked(fetchHealth).mockResolvedValue({ ok: true, nonebot2: "", console: {}, boot_id: "old", pallas_bot: "v5" });
  const result = waitForUpdateApplyJob("timeout", () => stream as unknown as EventSource);
  const failure = expect(result).rejects.toMatchObject({ message: expect.stringMatching(/重启超时/), result: { activation: "timeout" } });
  stream.emit(JSON.stringify({ type: "complete", phase: "done", result: {
    previous_boot_id: "old", restart_scheduled: true, tag: "v5", restart_at: Date.now() / 1000 - 179,
  } }));
  await vi.advanceTimersByTimeAsync(2000);
  await failure;
});

it("reports a true update failure recovered from a snapshot, not a connectivity error", async () => {
  const stream = new StubEventSource();
  const snapshot = vi.fn().mockResolvedValue({
    job_id: "update-2", kind: "bot", phase: "failed", error: "下载失败", message: "失败", progress_percent: 40,
  });
  const promise = waitForUpdateApplyJob("update-2", () => stream as unknown as EventSource, undefined, undefined, undefined, snapshot);
  const failure = expect(promise).rejects.toMatchObject({ name: InstallJobFailedError.name, message: "下载失败" });
  stream.onerror?.();
  await failure;
  expect(getActiveJob("update-apply")).toBeNull();
});

it("confirms only the new boot when a plugin batch has no Bot version target", async () => {
  const stream = new StubEventSource();
  vi.mocked(fetchHealth).mockResolvedValueOnce({ ok: true, nonebot2: "", console: {}, boot_id: "new", pallas_bot: "v4" });
  const result = waitForUpdateApplyJob("plugins-restart", () => stream as unknown as EventSource);
  stream.emit(JSON.stringify({ type: "complete", phase: "done", result: {
    previous_boot_id: "old", restart_scheduled: true, tick: { targets: { plugins: { result: "applied" } } },
  } }));
  await expect(result).resolves.toMatchObject({ result: { activation: "online", message: "Bot 已确认重新上线" } });
});

it("checks the nested Bot commit when a recovered batch has no top-level target", async () => {
  const stream = new StubEventSource();
  vi.mocked(fetchHealth).mockResolvedValueOnce({
    ok: true, nonebot2: "", console: {}, boot_id: "new", pallas_bot: "v5", pallas_commit: "different",
  });
  const result = waitForUpdateApplyJob("batch-restart", () => stream as unknown as EventSource);
  stream.emit(JSON.stringify({ type: "complete", phase: "done", result: {
    previous_boot_id: "old", restart_scheduled: true,
    tick: { targets: { bot: { tag: "v5", target_commit: "expected", recovery_ref: "refs/pallas/updates/batch" } } },
  } }));
  await expect(result).rejects.toMatchObject({
    message: expect.stringMatching(/版本不符/),
    result: { activation: "mismatch", tick: { targets: { bot: { recovery_ref: "refs/pallas/updates/batch" } } } },
  });
});
