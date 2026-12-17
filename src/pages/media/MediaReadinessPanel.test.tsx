// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import MediaReadinessPanel from "./MediaReadinessPanel";

it("shows actual readiness and routes to a missing prerequisite without executing it", async () => {
  const onChoose = vi.fn();
  render(<MemoryRouter><MediaReadinessPanel loading={false} onChoose={onChoose} data={{
    mode: "connect",
    capabilities: [{ id: "sing", label: "唱歌", state: "missing", checks: [
      { id: "model", label: "模型", status: "missing", reason: "缺少音色", required: true, action: "download_assets" },
      { id: "worker", label: "Worker", status: "unknown", reason: "无法验证远端进程", required: true },
    ] }],
    preflight: [],
  }}/></MemoryRouter>);
  expect(screen.getByText("连接已有服务")).toBeTruthy();
  const details = screen.getByText("唱歌").closest("details")!;
  expect(within(details).getByText("待配置")).toBeTruthy();
  await userEvent.click(screen.getByText("唱歌"));
  await userEvent.click(within(details).getByRole("button", { name: "媒体资产" }));
  expect(onChoose).toHaveBeenCalledWith("assets");
  expect(within(details).getByText("无法验证远端进程")).toBeTruthy();
});
