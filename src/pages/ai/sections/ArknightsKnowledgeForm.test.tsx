// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import ArknightsKnowledgeForm from "./ArknightsKnowledgeForm";

const api = vi.hoisted(() => ({ fetchKnowledgeResources: vi.fn(), prepareKnowledgeResources: vi.fn() }));
vi.mock("@/api/console", () => api);
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("shows known counts and status while update remains an explicit operation", async () => {
  const data = { enabled:true, ready:true, stage:"idle", operators:447, enemies:1636, packs:5, documents:18282 };
  api.fetchKnowledgeResources.mockResolvedValue(data);
  api.prepareKnowledgeResources.mockResolvedValue({ ...data, stage:"checking" });
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient()}><ArknightsKnowledgeForm fieldsCard fields={[{ name: "arknights_kb_enabled", label: "知识库开关", kind: "bool", current: true, default: true, required: false }]} fieldValues={{ arknights_kb_enabled: "true" }} onFieldChange={vi.fn()} /></QueryClientProvider>);
  const card = await screen.findByRole("region", {name:"知识库资料"});
  expect(await within(card).findByText("资料已就绪")).toBeTruthy();
  expect(card.closest("[data-config-fields-card]")).toBeNull();
  expect(screen.getByRole("region", { name: "干员资料" }).closest("[data-config-fields-card]")).toBeTruthy();
  expect(within(card).getByText("18,282")).toBeTruthy();
  expect(within(card).getByText(/首次可能占用较多流量和磁盘空间/)).toBeTruthy();
  expect(api.prepareKnowledgeResources).not.toHaveBeenCalled();
  await user.click(within(card).getByRole("button", {name:"检查更新"}));
  expect(api.prepareKnowledgeResources).toHaveBeenCalledTimes(1);
  expect(await within(card).findByText("正在检查资料和检索索引")).toBeTruthy();
});
