// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { http } from "@/api/http";
import DataPacksPage from "./DataPacksPage";

const pack = {
  id: "prts", label: "语料", source: "PRTS", installed: true, enabled: true,
  auto_update: false, interval_hours: 24, version: "v1", size_bytes: 1024,
  running: false, last_check: 0, last_success: 0, error: "",
};
const response = (packs = [pack], auto_update = true) => ({ data: { ok: true, data: { packs, auto_update } } });

function setup() {
  const get = vi.spyOn(http, "get").mockResolvedValue(response());
  const post = vi.spyOn(http, "post").mockResolvedValue({ data: { ok: true } });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<MemoryRouter><QueryClientProvider client={client}><DataPacksPage /></QueryClientProvider></MemoryRouter>);
  return { get, post };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("validates whole hours, preserves edits on failure and only saves the selected pack", async () => {
  const { get, post } = setup();
  const input = await screen.findByRole("spinbutton") as HTMLInputElement;
  fireEvent.click(screen.getByLabelText("语料自动更新"));
  const save = screen.getByRole("button", { name: "保存" });
  for (const value of ["", "0", "721", "1.5", "1", "720"]) {
    fireEvent.change(input, { target: { value } });
    expect(save.hasAttribute("disabled")).toBe(!["1", "720"].includes(value));
  }
  post.mockRejectedValueOnce(new Error("无法写入"));
  fireEvent.click(save);
  await screen.findByText(/无法写入/);
  expect(input.value).toBe("720");
  get.mockResolvedValue(response([{ ...pack, auto_update: true, interval_hours: 720 }]));
  fireEvent.click(save);
  await waitFor(() => expect(screen.queryByText("未保存")).toBeNull());
  expect(post).toHaveBeenLastCalledWith("/data-packs/config", {
    id: "prts", enabled: true, auto_update: true, interval_hours: 720,
  }, undefined);
});

it("updates all enabled packs, polls while running and retains a draft and the installed version on failure", async () => {
  const { get, post } = setup();
  const input = await screen.findByRole("spinbutton") as HTMLInputElement;
  fireEvent.change(input, { target: { value: "12" } });
  get.mockResolvedValueOnce(response([{ ...pack, running: true }]))
    .mockResolvedValue(response([{ ...pack, error: "下载失败" }]));
  fireEvent.click(screen.getByRole("button", { name: "全部更新" }));
  await screen.findByText("更新中");
  expect(post).toHaveBeenCalledWith("/data-packs/update", {}, undefined);
  await screen.findByText(/本地已有资料/, {}, { timeout: 4500 });
  expect(input.value).toBe("12");
  expect(get).toHaveBeenCalledTimes(3);
});

it("sends the global switch and single update separately, then reloads", async () => {
  const { get, post } = setup();
  const toggle = await screen.findByLabelText("全局自动更新");
  get.mockResolvedValue(response([pack], false));
  fireEvent.click(toggle);
  await waitFor(() => expect((toggle as HTMLInputElement).checked).toBe(false));
  expect(post).toHaveBeenCalledWith("/data-packs/config", { auto_update: false }, undefined);
  fireEvent.click(screen.getByRole("button", { name: "立即更新" }));
  await waitFor(() => expect(get).toHaveBeenCalledTimes(3));
  expect(post).toHaveBeenLastCalledWith("/data-packs/update", { id: "prts" }, undefined);
});

it("keeps the enabled draft when a successful POST is not reflected in the next read", async () => {
  const { post } = setup();
  fireEvent.click(await screen.findByLabelText("语料启用"));
  fireEvent.click(screen.getByRole("button", { name: "保存" }));
  await screen.findByText(/设置未生效/);
  expect(post).toHaveBeenCalledWith("/data-packs/config", {
    id: "prts", enabled: false, auto_update: false, interval_hours: 24,
  }, undefined);
  expect(screen.getByText("未保存")).toBeTruthy();
});

it("distinguishes a failed refresh from an empty list and allows retry", async () => {
  const { get } = setup();
  await screen.findByText("语料");
  get.mockRejectedValueOnce(new Error("服务不可用")).mockResolvedValue(response([]));
  fireEvent.click(screen.getByRole("button", { name: "刷新" }));
  await screen.findByText(/服务不可用/);
  expect(screen.getByText("语料")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "刷新" }));
  await screen.findByText("暂无数据包");
  expect(screen.queryByText(/服务不可用/)).toBeNull();
});

it("keeps the draft and reports a save that could not be confirmed", async () => {
  const { get } = setup();
  const input = await screen.findByRole("spinbutton") as HTMLInputElement;
  fireEvent.change(input, { target: { value: "48" } });
  get.mockRejectedValueOnce(new Error("回读不可用"));
  fireEvent.click(screen.getByRole("button", { name: "保存" }));
  await screen.findByText(/暂无法确认设置是否生效/);
  expect(input.value).toBe("48");
  expect(screen.getByText("未保存")).toBeTruthy();
  get.mockResolvedValue(response([{ ...pack, interval_hours: 48 }]));
  fireEvent.click(screen.getByRole("button", { name: "保存" }));
  await screen.findByRole("button", { name: "已保存" });
  expect(screen.queryByText("未保存")).toBeNull();
});

it("discovers externally started updates on an idle poll without resetting edits", async () => {
  const { get } = setup();
  const input = await screen.findByRole("spinbutton") as HTMLInputElement;
  fireEvent.change(input, { target: { value: "48" } });
  // Fake timers after the initial fetch; the page's polling observer is active.
  vi.useFakeTimers();
  try {
    get.mockResolvedValue(response([{ ...pack, running: true }]));
    // Refetch once to reschedule the real-time timer against the fake clock.
    fireEvent.click(screen.getByRole("button", { name: "刷新" }));
    get.mockResolvedValue(response());
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(input.value).toBe("48");
    get.mockResolvedValue(response([{ ...pack, running: true }]));
    await act(async () => { await vi.advanceTimersByTimeAsync(30_100); });
    expect(screen.getByText("更新中")).toBeTruthy();
    expect(input.value).toBe("48");
    get.mockResolvedValue(response([{ ...pack, version: "v2" }]));
    await act(async () => { await vi.advanceTimersByTimeAsync(2100); });
    expect(screen.getByText("v2")).toBeTruthy();
    expect(input.value).toBe("48");
  } finally {
    vi.useRealTimers();
  }
});

it("clears an unconfirmed save warning when a later refresh confirms the requested values", async () => {
  const { get, post } = setup();
  const input = await screen.findByRole("spinbutton") as HTMLInputElement;
  fireEvent.change(input, { target: { value: "48" } });
  get.mockRejectedValueOnce(new Error("回读不可用"));
  fireEvent.click(screen.getByRole("button", { name: "保存" }));
  await screen.findByText(/暂无法确认设置是否生效/);
  expect(screen.getAllByRole("alert")).toHaveLength(1);
  get.mockResolvedValue(response([{ ...pack, interval_hours: 48 }]));
  fireEvent.click(screen.getByRole("button", { name: "刷新" }));
  await waitFor(() => expect(screen.queryByText(/暂无法确认设置是否生效/)).toBeNull());
  expect(screen.queryByText("未保存")).toBeNull();
  expect(post).toHaveBeenCalledTimes(1);
});
