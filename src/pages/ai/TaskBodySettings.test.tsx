// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import TaskBodySettings from "./TaskBodySettings";

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }));
vi.mock("@/api/http", () => ({ http: api }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

it("requires explicit opt-in and clears cached task bodies when disabled", async () => {
  const user = userEvent.setup();
  let enabled = false;
  const result = () => ({ data: { ok: true, data: { enabled, retention_hours: 48, failed_draw_hours: 168, max_records: 20000 } } });
  api.get.mockImplementation(async () => result());
  api.put.mockImplementation(async (_path, data) => { enabled = data.enabled; return result(); });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const keys = [["media-tasks", "detail", "sample"], ["chat-turn", {}, "sample"]];
  for (const key of keys) client.setQueryData(key, { body: { input_text: "sample body" }, state: "sent" });
  const listKey = ["chat-turns", { include_content: true }];
  client.setQueryData(listKey, { items: [{ turn_id: "example", trigger_preview: { text: "sample list body" } }] });
  render(<QueryClientProvider client={client}><TaskBodySettings /></QueryClientProvider>);
  const input = screen.getByRole("checkbox", { name: "记录任务正文" }) as HTMLInputElement;
  await waitFor(() => expect(input.disabled).toBe(false));
  expect(input.checked).toBe(false);
  await user.click(input);
  expect(await screen.findByText(/48 小时，画画失败正文最长 168 小时，共 20,000 条/)).toBeTruthy();
  expect(api.put).not.toHaveBeenCalled();
  await user.click(await screen.findByRole("button", { name: "取消" }));
  await waitFor(() => expect(input.disabled).toBe(false));
  expect(input.checked).toBe(false);
  await user.click(input);
  await user.click(await screen.findByRole("button", { name: "开启记录" }));
  await waitFor(() => expect(input.checked && !input.disabled).toBe(true));
  expect(api.put).toHaveBeenCalledWith("/llm/task-body-setting", { enabled: true });
  await user.click(input);
  await user.click(await screen.findByRole("button", { name: "关闭并清除" }));
  await waitFor(() => expect(!input.checked && !input.disabled).toBe(true));
  expect(api.put).toHaveBeenCalledWith("/llm/task-body-setting", { enabled: false });
  for (const key of keys) expect(client.getQueryData(key)).toEqual({ body: null, state: "sent" });
  expect(client.getQueryData(listKey)).toEqual({ items: [{ turn_id: "example", trigger_preview: null }] });
});
