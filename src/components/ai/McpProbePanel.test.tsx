// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import McpProbePanel from "./McpProbePanel";

const api = vi.hoisted(() => ({ probe: vi.fn() }));
vi.mock("@/api/mcpProbeApi", async importOriginal => ({
  ...await importOriginal<typeof import("@/api/mcpProbeApi")>(),
  probeMcpServer: api.probe,
}));
const result = {
  server_id: "test", transport: "http", server_enabled: true, ok: true, error_code: "",
  tools: [{name:"search",enabled:true,read_only_hint:true},{name:"write",enabled:false,read_only_hint:false}],
  truncated:false,elapsed_ms:12,
};
const props = { serverId:"test", transport:"http" as const, canProbe:true, enabledTools:["search","old"], onApplyTools:vi.fn() };
afterEach(() => {cleanup();vi.clearAllMocks();});

it("probes only on manual click and applies the selected names as draft, preserving unseen saved names", async () => {
  api.probe.mockResolvedValue(result);
  const user= userEvent.setup();
  render(<McpProbePanel {...props} />);
  expect(api.probe).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button",{name:"测试连接"}));
  expect(api.probe).toHaveBeenCalledExactlyOnceWith("test",false,expect.any(AbortSignal));
  expect(await screen.findByText("连接成功")).toBeTruthy();
  const search=screen.getByRole("checkbox",{name:"search"});
  expect(search.getAttribute("aria-checked")).toBe("true");
  expect(screen.getByText("保留 1 个本次未发现的已允许工具")).toBeTruthy();
  await user.click(screen.getByRole("checkbox",{name:"write"}));
  expect(props.onApplyTools).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button",{name:"采用所选工具"}));
  expect(props.onApplyTools).toHaveBeenCalledExactlyOnceWith(["search","old","write"]);
});

it("requires confirmation to start a saved local command", async () => {
  api.probe.mockResolvedValue({...result,transport:"stdio"});
  const user=userEvent.setup();
  render(<McpProbePanel {...props} transport="stdio" />);
  await user.click(screen.getByRole("button",{name:"测试连接"}));
  const dialog=await screen.findByRole("alertdialog");
  expect(api.probe).not.toHaveBeenCalled();
  await user.click(within(dialog).getByRole("button",{name:"取消"}));
  await waitFor(()=>expect(screen.queryByRole("alertdialog")).toBeNull());
  await user.click(screen.getByRole("button",{name:"测试连接"}));
  await user.click(within(await screen.findByRole("alertdialog")).getByRole("button",{name:"确认连接测试"}));
  await screen.findByText("连接成功");
  expect(api.probe).toHaveBeenCalledExactlyOnceWith("test",true,expect.any(AbortSignal));
});

it("does not probe or adopt tools while the configuration is an unsaved draft", async () => {
  const user=userEvent.setup();
  render(<McpProbePanel {...props} canProbe={false}/>);
  const button=screen.getByRole("button",{name:"测试连接"}) as HTMLButtonElement;
  expect(button.disabled).toBe(true);
  await user.click(button);
  expect(api.probe).not.toHaveBeenCalled();
});

it("does not show obsolete probe results after the target or saved configuration changes", async () => {
  let resolve: (value:typeof result)=>void=()=>undefined;
  api.probe.mockImplementation(()=>new Promise(r=>{resolve=r;}));
  const user=userEvent.setup();
  const {rerender}=render(<McpProbePanel {...props}/>);
  await user.click(screen.getByRole("button",{name:"测试连接"}));
  const signal=api.probe.mock.calls[0][2] as AbortSignal;
  rerender(<McpProbePanel {...props} serverId="new" />);
  expect(signal.aborted).toBe(true);
  resolve(result);
  await waitFor(()=>expect(screen.queryByText("连接成功")).toBeNull());
});

it("never interprets an empty selected list as allowing all tools", async () => {
  api.probe.mockResolvedValue(result);
  const user=userEvent.setup();
  render(<McpProbePanel {...props} enabledTools={["search"]}/>);
  await user.click(screen.getByRole("button",{name:"测试连接"}));
  await user.click(await screen.findByRole("checkbox",{name:"search"}));
  expect((screen.getByRole("button",{name:"采用所选工具"}) as HTMLButtonElement).disabled).toBe(true);
});
