// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import AiConfigPage from "./AiConfigPage";

const api = vi.hoisted(() => ({ fetchCommonConfig:vi.fn(), putCommonConfig:vi.fn(), fetchCommonConfigRaw:vi.fn(), putCommonConfigRaw:vi.fn() }));
vi.mock("@/api/console", () => api);
vi.mock("@/pages/ai/sections/AiConfigProviderSection", () => ({default: () => <button>保存服务商</button>}));
vi.mock("@/hooks/useBotFavorites", () => ({ useBotFavorites: () => ({ favorites: new Set(), toggleFavorite: vi.fn() }) }));
vi.mock("@/components/config/DynamicConfigPanel", () => ({default: () => null}));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("places only the active ordinary configuration save in the fixed navigation and preserves provider save", async () => {
  const field = {name:"policy_demo",label:"测试策略",kind:"bool",current:false,default:false,description:"",required:false,env_key:"POLICY_DEMO"};
  let current = false;
  api.fetchCommonConfig.mockImplementation(async () => ({fields:[{...field,current}],llm_ui:{panels:[{id:"session",title:"会话配置",field_names:["policy_demo"],groups:[]}]}}));
  api.putCommonConfig.mockImplementation(async (_section, values:{policy_demo:boolean}) => {current=values.policy_demo;return {}});
  const user=userEvent.setup();
  const router=createMemoryRouter([{path:"/ai/config/:section",element:<AiConfigPage/>}],{initialEntries:["/ai/config/session"]});
  render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><RouterProvider router={router}/></QueryClientProvider>);
  const toggle=await screen.findByRole("checkbox",{name:"测试策略"});
  const save=await screen.findByRole("button",{name:/^保存$/});
  const nav=screen.getByRole("navigation",{name:"AI 配置分区"});
  expect(nav.parentElement?.parentElement?.contains(save)).toBe(true);
  expect(save.closest(".page-viewport__body")).toBeNull();
  expect((save as HTMLButtonElement).disabled).toBe(true);
  await user.click(toggle);
  await waitFor(()=>expect((save as HTMLButtonElement).disabled).toBe(false));
  await user.click(save);
  await waitFor(()=>expect(api.putCommonConfig).toHaveBeenCalledExactlyOnceWith("llm",{policy_demo:true}));
  await user.click(within(nav).getByRole("link",{name:"模型"}));
  expect(await screen.findByRole("button",{name:"保存服务商"})).toBeTruthy();
  expect(screen.queryByRole("button",{name:/^保存$/})).toBeNull();
});
