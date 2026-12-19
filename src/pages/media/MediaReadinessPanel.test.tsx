// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import MediaReadinessPanel from "./MediaReadinessPanel";
afterEach(cleanup);

it("shows actual readiness and routes to a missing prerequisite without executing it", async () => {
  const onChoose = vi.fn();
  render(<MemoryRouter><MediaReadinessPanel loading={false} onChoose={onChoose} data={{
    mode: "connect",
    capabilities: [{ id: "sing", label: "唱歌", state: "missing", checks: [
      { id: "model", label: "模型", status: "missing", reason: "缺少音色", required: true, action: "download_assets" },
      { id: "worker", label: "Worker", status: "unknown", reason: "无法验证远端进程", required: true },
    ] }],
    preflight: [
      { id: "queue", label: "队列", status: "failed", reason: "连接失败", required: true },
      { id: "optional", label: "可选项", status: "unknown", reason: "未检测", required: false },
    ],
  }}/></MemoryRouter>);
  expect(screen.getByText("环境预检").closest("summary")?.textContent).toContain("1 项待确认");
  expect(screen.getByText("连接已有服务")).toBeTruthy();
  const details = screen.getByText("唱歌").closest("details")!;
  expect(within(details).getByText("待配置")).toBeTruthy();
  await userEvent.click(screen.getByText("唱歌"));
  await userEvent.click(within(details).getByRole("button", { name: "媒体资产" }));
  expect(onChoose).toHaveBeenCalledWith("assets");
  expect(within(details).getByText("无法验证远端进程")).toBeTruthy();
});

it("does not show a stale or inconsistent readiness badge and filters failures by capability", async () => {
  const onRecheck = vi.fn();
  render(<MemoryRouter><MediaReadinessPanel loading={false} error="刷新失败" onRecheck={onRecheck} onChoose={vi.fn()} data={{ mode:"local", preflight:[], capabilities:[{ id:"tts", label:"牛牛说", state:"ready", checks:[{id:"worker", label:"队列消费", status:"unknown", required:true, reason:"待复检"}] }] }} /></MemoryRouter>);
  expect(screen.queryByText("可用", {exact:true})).toBeNull();
  expect(screen.queryByText("环境预检")).toBeNull();
  expect(screen.getByText("待确认", {exact:true})).toBeTruthy();
  await userEvent.click(screen.getByText("牛牛说"));
  expect(screen.getByRole("link",{name:"最近失败任务"}).getAttribute("href")).toContain("capability=tts&state=failed");
  await userEvent.click(screen.getByRole("button",{name:"复检"}));
  expect(onRecheck).toHaveBeenCalled();
});

it("links a feature blocker to its actual service configuration section", async () => {
  render(<MemoryRouter initialEntries={["/media?panel=tts"]}><MediaReadinessPanel loading={false} onChoose={vi.fn()} data={{mode:"local", preflight:[], capabilities:[{id:"tts",label:"牛牛说",state:"missing",checks:[{id:"auth",label:"API 鉴权",status:"missing",reason:"缺少连接设置",required:true,action:"configure_token"}]}]}} /></MemoryRouter>);
  await userEvent.click(screen.getByText("牛牛说"));
  expect(screen.getByRole("link",{name:"连接设置"}).getAttribute("href")).toBe("/media?panel=service#media-connect-runtime");
});


it.each(["service", "runtime", "connection", "sing"])("uses router navigation for runtime settings from %s, including repeat visits", async panel => {
  function LocationProbe() {
    const location = useLocation();
    return <output data-testid="location">{location.pathname}{location.search}{location.hash}|{location.key}</output>;
  }
  render(<MemoryRouter initialEntries={[`/media?panel=${panel}&scope=kept`]}>
    <MediaReadinessPanel loading={false} onChoose={vi.fn()} data={{ mode:"local", preflight:[], capabilities:[
      { id:"sing", label:"唱歌",state:"missing",checks:[{id:"runtime",label:"服务",status:"missing",reason:"待设置",required:true,action:"configure_runtime"}] }
    ] }} />
    <LocationProbe />
  </MemoryRouter>);
  await userEvent.click(screen.getByText("唱歌"));
  const link = screen.getByRole("link",{name:"运行设置"});
  const dest = `/media?panel=${panel === "sing" ? "service" : panel}&scope=kept#media-install-runtime`;
  expect(link.getAttribute("href")).toBe(dest);
  await userEvent.click(link);
  const first = screen.getByTestId("location").textContent;
  expect(first).toContain(dest);
  await userEvent.click(link);
  expect(screen.getByTestId("location").textContent).toContain(dest);
  expect(screen.getByTestId("location").textContent).not.toBe(first);
});
