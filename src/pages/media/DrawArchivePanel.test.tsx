// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import DrawArchivePanel from "./DrawArchivePanel";
import { fetchDrawArchive, deleteDrawArchive } from "@/api/drawArchiveApi";

vi.mock("@/api/drawArchiveApi", async importOriginal => ({
  ...await importOriginal<typeof import("@/api/drawArchiveApi")>(),
  fetchDrawArchive: vi.fn(), deleteDrawArchive: vi.fn(),
}));
vi.mock("@/hooks/useConsoleConfirm", () => ({ useConsoleConfirm: () => ({ confirm: async () => true, confirmDialog: null }) }));
afterEach(cleanup);

it("filters archive, previews matching image and removes only selected items after confirmation", async () => {
  const row = { id: "a".repeat(64), bot_id: "12", group_id: "34", user_id: "56", created_at: 1760000000, size: 100 };
  vi.mocked(fetchDrawArchive).mockResolvedValue({ total: 1, total_bytes: 100, items: [row] });
  vi.mocked(deleteDrawArchive).mockResolvedValue(1);
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><DrawArchivePanel /></QueryClientProvider>);
  await screen.findByText("Bot 12", {}, { timeout: 10000 });
  expect(screen.getByText("Bot 12").closest("article")?.getAttribute("data-entering")).toBe("true");
  await user.type(screen.getByLabelText("群号"), "34");
  await user.click(screen.getByRole("button", { name: "筛选" }));
  await waitFor(() => expect(fetchDrawArchive).toHaveBeenLastCalledWith({ group_id: "34" }, 0, 12));
  await user.click(screen.getByRole("button", { name: /放大归档图片/ }));
  expect(await screen.findByRole("dialog")).not.toBeNull();
  await user.click(screen.getByRole("button", { name: "关闭" }));
  await user.click(screen.getByRole("checkbox", { name: /选择图片/ }));
  await user.click(screen.getByRole("button", { name: "清理选中 (1)" }));
  await waitFor(() => expect(deleteDrawArchive).toHaveBeenCalledWith([row.id]));
});


it("keeps applied filters when collapsing and reopens without losing the draft", async () => {
  vi.mocked(fetchDrawArchive).mockResolvedValue({ total: 0, total_bytes: 0, items: [] });
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><DrawArchivePanel /></QueryClientProvider>);
  const toggle = screen.getByRole("button", { name: "展开筛选条件" });
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  await user.click(toggle);
  await user.type(screen.getByLabelText("Bot ID"), "12");
  await user.click(screen.getByRole("button", { name: "收起筛选条件" }));
  await user.click(toggle);
  expect((screen.getByLabelText("Bot ID") as HTMLInputElement).value).toBe("12");
  await waitFor(() => expect(screen.getByRole("button", { name: "筛选" }).hasAttribute("disabled")).toBe(false));
  await user.click(screen.getByRole("button", { name: "筛选" }));
  await waitFor(() => expect(fetchDrawArchive).toHaveBeenLastCalledWith({ bot_id: "12" }, 0, 12));
  const applied = screen.getByRole("button", { name: "展开筛选条件 (1)" });
  expect(applied.getAttribute("aria-expanded")).toBe("false");
  await user.click(applied);
  await user.click(screen.getByRole("button", { name: "清除筛选" }));
  await waitFor(() => expect(fetchDrawArchive).toHaveBeenLastCalledWith({}, 0, 12));
});
