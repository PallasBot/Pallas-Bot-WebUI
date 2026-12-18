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
