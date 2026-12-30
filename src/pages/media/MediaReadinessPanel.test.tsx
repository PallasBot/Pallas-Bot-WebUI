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

it("summarizes real ready capability ratio and attention count conservatively", () => {
  render(<MemoryRouter><MediaReadinessPanel loading={false} onChoose={vi.fn()} data={{
    mode: "local",
    capabilities: [
      { id: "sing", label: "唱歌", state: "ready", checks: [{ id: "model", label: "模型", status: "ok", reason: "已就绪", required: true }] },
      { id: "tts", label: "牛牛说", state: "missing", checks: [{ id: "voice", label: "音色", status: "missing", reason: "缺少参考音频", required: true, action: "download_assets" }] },
    ],
    preflight: [
      { id: "redis", label: "队列", status: "ok", reason: "已连接", required: true },
    ],
  }} /></MemoryRouter>);
  expect(screen.getByText("已就绪 1/2")).toBeTruthy();
  expect(screen.getByText("1 项需处理")).toBeTruthy();
  expect(screen.getByText("唱歌").closest("summary")?.textContent).toContain("全部检查通过");
  expect(screen.getByText("牛牛说").closest("summary")?.textContent).toContain("1 项待确认 · 音色");
});

it("does not report all checks passed when optional checks fail", () => {
  const checks = [{ id: "optional", label: "可选模型", status: "failed" as const, reason: "模型不可用", required: false }];
  render(<MemoryRouter><MediaReadinessPanel loading={false} onChoose={vi.fn()} data={{
    mode: "local",
    capabilities: [{ id: "sing", label: "唱歌", state: "ready", checks }],
    preflight: checks,
  }} /></MemoryRouter>);
  expect(screen.getByText("已就绪 1/1")).toBeTruthy();
  expect(screen.queryAllByText("全部检查通过")).toHaveLength(0);
  expect(screen.queryByText("基础预检通过")).toBeNull();
});

it("keeps a feature blocker visible before opening the diagnostic details", async () => {
  const onRecheck = vi.fn();
  render(<MemoryRouter><MediaReadinessPanel loading={false} onChoose={vi.fn()} onRecheck={onRecheck}
    capabilityFilter={["tts"]} data={{ mode: "local", preflight: [], capabilities: [
      { id: "tts", label: "牛牛说", state: "missing", checks: [
        { id: "model", label: "音色模型", status: "missing", reason: "未下载", required: true },
      ] },
      { id: "sing", label: "唱歌", state: "ready", checks: [] },
    ] }} /></MemoryRouter>);
  const summary = screen.getByText("能力检查").closest("summary")!;
  expect(summary.textContent).toContain("牛牛说 · 待配置 · 音色模型");
  expect(summary.textContent).not.toContain("唱歌");
  await userEvent.click(summary);
  await userEvent.click(screen.getByRole("button", { name: "复检" }));
  expect(onRecheck).toHaveBeenCalledOnce();
});

it("has an actual checking state before initial data and preserves expanded details during a recheck", async () => {
  const onChoose = vi.fn();
  const onRecheck = vi.fn();
  const data = { mode: "local" as const, preflight: [], capabilities: [{ id: "request" as const, label: "点歌", state: "unknown" as const, checks: [{ id: "source", label: "媒体来源", status: "unknown" as const, required: true, reason: "待复检", action: "recheck" }] }] };
  const wrap = (loading: boolean, refreshing: boolean, snapshot?: typeof data) => <MemoryRouter><MediaReadinessPanel loading={loading} refreshing={refreshing} onChoose={onChoose} onRecheck={onRecheck} capabilityFilter={["request"]} data={snapshot} /></MemoryRouter>;
  const view = render(wrap(true, true));
  const summary = screen.getByText("能力检查").closest("summary")!;
  expect(summary.textContent).toContain("检查中");
  expect(summary.textContent).not.toContain("待确认");
  await userEvent.click(summary);
  expect(screen.getByRole("progressbar", { name: "能力检查中" }).hasAttribute("aria-valuenow")).toBe(false);
  view.rerender(wrap(false, false, data));
  expect(summary.closest("details")?.open).toBe(true);
  expect(summary.textContent).toContain("点歌 · 待确认");
  await userEvent.click(screen.getByText("点歌", { exact: true }));
  view.rerender(wrap(false, true, data));
  expect(summary.textContent).toContain("检查中");
  expect(summary.textContent).not.toContain("待确认");
  expect(screen.getByText(/下方为上次结果/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "检查中" }).hasAttribute("disabled")).toBe(true);
  expect(screen.getByRole("button", { name: "复检" }).hasAttribute("disabled")).toBe(true);
  expect(screen.getByRole("progressbar", { name: "能力检查中" })).toBeTruthy();
  view.rerender(wrap(false, false, data));
  expect(summary.textContent).toContain("待确认");
  expect(screen.queryByRole("progressbar", { name: "能力检查中" })).toBeNull();
});
