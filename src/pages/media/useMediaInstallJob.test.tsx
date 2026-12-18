// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useMediaInstallJob } from "./useMediaInstallJob";
const api = vi.hoisted(() => ({ latest: vi.fn(), snapshot: vi.fn(), open: vi.fn(), active: vi.fn() }));
vi.mock("@/api/console", () => ({ fetchLatestAiInstallJob: api.latest, fetchAiInstallJobSnapshot: api.snapshot, openAiInstallJobEventSource: api.open }));
vi.mock("@/api/consoleApi", () => ({ fetchAiInstallJobActive: api.active }));
class Stream {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  close = vi.fn();
  emit(data: unknown) { this.onmessage?.({ data: JSON.stringify(data) } as MessageEvent); }
}
const running = { job_id: "j", phase: "running", updated_at: 100, progress_percent: 90 };
beforeEach(() => { vi.resetAllMocks(); sessionStorage.clear(); });
afterEach(() => { vi.useRealTimers(); });
it("reads the durable latest snapshot before subscription and does not replay older percent", async () => {
  const stream = new Stream(); api.open.mockReturnValue(stream); api.latest.mockResolvedValue(running);
  const { result, unmount } = renderHook(useMediaInstallJob);
  await waitFor(() => expect(api.open).toHaveBeenCalledWith("j"));
  expect(api.latest.mock.invocationCallOrder[0]).toBeLessThan(api.open.mock.invocationCallOrder[0]);
  act(() => stream.emit({ type: "progress", phase: "running", ts: 99, progress_percent: 1 }));
  expect(result.current.job?.progress_percent).toBe(90);
  api.snapshot.mockResolvedValue({ ...running, phase: "failed", recovery_state: "requires_recheck" });
  act(() => stream.emit({ type: "complete", phase: "done", progress_percent: 100 }));
  await waitFor(() => expect(result.current.job?.recovery_state).toBe("requires_recheck"));
  expect(result.current.job?.phase).toBe("failed"); unmount();
});
it("preserves last observed state when SSE is disconnected; terminal snapshot restored without SSE", async () => {
  const stream = new Stream(); api.open.mockReturnValue(stream); api.latest.mockResolvedValue(running);
  const hook = renderHook(useMediaInstallJob);
  await waitFor(() => expect(api.open).toHaveBeenCalled());
  act(() => stream.onopen?.()); expect(hook.result.current.connected).toBe(true);
  act(() => stream.onerror?.()); expect(hook.result.current.connected).toBe(false); expect(hook.result.current.job?.updated_at).toBe(100);
  hook.unmount(); sessionStorage.clear(); api.open.mockClear();
  api.latest.mockResolvedValue({ ...running, phase: "failed", recovery_state: "requires_recheck" });
  const restored = renderHook(useMediaInstallJob);
  await waitFor(() => expect(restored.result.current.job?.phase).toBe("failed"));
  expect(api.open).not.toHaveBeenCalled(); restored.unmount();
});

it("prefers server latest even when the browser stored an older task", async () => {
  sessionStorage.setItem("pallas.console.activeJobs.v1",JSON.stringify({"ai-install":{jobId:"older",updatedAt:1}}));
  api.latest.mockResolvedValue({ ...running, phase:"failed", recovery_state:"requires_recheck" });
  const {result,unmount}=renderHook(useMediaInstallJob);
  await waitFor(()=>expect(result.current.job?.job_id).toBe("j"));
  expect(api.snapshot).not.toHaveBeenCalled();unmount();
});
