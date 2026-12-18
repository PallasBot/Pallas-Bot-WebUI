// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import MediaRedisSettings from "./MediaRedisSettings";
const api = vi.hoisted(() => ({get:vi.fn(),post:vi.fn(),put:vi.fn()}));
vi.mock("@/api/http",()=>({http:api}));
afterEach(()=>{cleanup();vi.resetAllMocks()});
const snap = {source:"file",editable:true,revision:"one",endpoint:{scheme:"redis",host:"127.0.0.1",port:6379,db:1,has_auth:true}};
const wrapped = <T,>(data:T) => ({data:{ok:true,data}});
function mount() {
  render(<QueryClientProvider client={new QueryClient()}><MediaRedisSettings onRecheck={vi.fn()} rechecking={false}/></QueryClientProvider>);
}
it("tests without persisting, then saves only after separate confirmation and clears the input", async () => {
  api.get.mockResolvedValue(wrapped(snap));
  api.post.mockResolvedValue(wrapped({ok:true,endpoint:snap.endpoint}));
  api.put.mockResolvedValue(wrapped({...snap,revision:"two",restart_required:true}));
  mount();
  fireEvent.click(await screen.findByText("更换连接"));
  const input = screen.getByLabelText("完整 Redis URL");
  expect(input).toHaveProperty("type","password");
  const candidate = "redis://:fixture-secret@127.0.0.1:6379/1";
  fireEvent.change(input,{target:{value:candidate}});
  fireEvent.click(screen.getByText("测试候选连接"));
  await waitFor(()=>expect(api.post).toHaveBeenCalledWith("/ai-extension/redis/test",{url:candidate,revision:"one"}));
  expect(api.put).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByText("检查保存影响"));
  fireEvent.click(screen.getByText("确认保存"));
  await waitFor(()=>expect(api.put).toHaveBeenCalledWith("/ai-extension/redis",{url:candidate,revision:"one",confirmed:true}));
  await waitFor(()=>expect(screen.queryByLabelText("完整 Redis URL")).toBeNull());
  expect(document.body.textContent).not.toContain("fixture-secret");
});
it("offers no write controls for managed connections or missing endpoints",async()=>{
  api.get.mockResolvedValueOnce(wrapped({...snap,source:"managed",editable:false}));
  mount();
  await screen.findByText("此连接由本机托管，不可在此更换");
  expect(screen.queryByText("更换连接")).toBeNull();
  cleanup();
  api.get.mockRejectedValueOnce({isAxiosError:true,response:{status:404}});
  mount();
  await screen.findByText(/当前 Bot 不支持此设置/);
  expect(screen.queryByText("复检任务队列")).toBeNull();
});

it("shows source, endpoint metadata and independent check badges without inventing readiness", async () => {
  api.get.mockResolvedValue(wrapped({
    ...snap, editable: false, readonly_reason: "redis_runtime_running",
    endpoint: {scheme:"redis",host:"localhost",port:6379,db:1,has_auth:false},
    connection_ok: true, consumers_ok: null,
  }));
  mount();
  const card = await screen.findByRole("region", {name: "任务队列 · Redis"});
  await screen.findByText("localhost:6379");
  expect(screen.getByText("连接地址 · REDIS")).toBeTruthy();
  expect(card.textContent).toContain("AI 配置文件");
  expect(screen.getByText("未配置认证")).toBeTruthy();
  const checks = screen.getByRole("group", {name: "队列检查状态"});
  expect(checks.textContent).toContain("连接通过");
  expect(checks.textContent).toContain("消费者待确认");
  expect(screen.getByText("通过").className).toContain("badge--success");
  expect(screen.getByText("待确认").className).toContain("badge--pending");
  expect(screen.getByText(/请先停止接单，排空任务/)).toBeTruthy();
  expect(screen.queryByText("更换连接")).toBeNull();
  expect(screen.getByRole("button", {name:"测试连接"}).getAttribute("data-control-size")).toBe("sm");
  expect(api.put).not.toHaveBeenCalled();
});

it("handles absent endpoints, failed checks and source conflicts conservatively", async () => {
  api.get.mockResolvedValue(wrapped({
    ...snap, editable: false, endpoint:null, connection_ok:false, consumers_ok:false,
    conflict_sources:["ai_file","environment"],
  }));
  mount();
  await screen.findByText("连接配置不一致：AI .env 与 PALLAS_REDIS_URL；请在部署端统一后复检");
  expect(screen.getByText("未确认")).toBeTruthy();
  expect(screen.getAllByText("未通过")).toHaveLength(2);
  expect(screen.queryByText("未配置认证")).toBeNull();
  expect(screen.queryByText("测试连接")).toBeNull();
  expect(screen.queryByText("更换连接")).toBeNull();
  expect(screen.getByRole("button", {name:"复检任务队列"})).toBeTruthy();
});
