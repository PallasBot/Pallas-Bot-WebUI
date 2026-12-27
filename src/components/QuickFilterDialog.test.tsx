// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useState } from "react";
import { http } from "@/api/http";
import { pushConsoleToast } from "@/utils/consoleToast";
import QuickFilterDialog, { filterTermCandidates, type QuickFilterDialogProps } from "./QuickFilterDialog";

vi.mock("@/api/fullConsole", () => ({
  fetchBotConfigs: vi.fn(async () => [{ account: 345678 }]),
  fetchGroupConfigs: vi.fn(async () => [{ group_id: 876543 }]),
  fetchGroupList: vi.fn(async () => ({ groups: [{ group_id: 234567, group_name: "测试群" }] })),
}));
vi.mock("@/utils/consoleToast", () => ({ pushConsoleToast: vi.fn() }));

class TestResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", TestResizeObserver);
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

function renderDialog(props: Partial<QuickFilterDialogProps> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  function Harness({ sourceText = "苹果 香蕉" }: { sourceText?: string | null }) {
    const [open, setOpen] = useState(false);
    return <>
      <button onClick={() => setOpen(true)}>详情添加</button>
      <QuickFilterDialog open={open} onOpenChange={setOpen} botId={123456} groupId={654321}
        {...props} sourceText={sourceText} />
    </>;
  }
  const wrap = (sourceText?: string | null) => <QueryClientProvider client={client}><Harness sourceText={sourceText} /></QueryClientProvider>;
  const result = render(wrap());
  const user = userEvent.setup();
  return { user, invalidate, changeSource: (text: string | null) => result.rerender(wrap(text)) };
}

function addButton(scope: "Bot" | "群") {
  return screen.getByRole("button", { name: `添加到${scope === "Bot" ? " Bot" : scope}` }) as HTMLButtonElement;
}

it("does not write on opening or selecting a local segment, and appends only the explicit word and scope", async () => {
  const post = vi.spyOn(http, "post").mockResolvedValue({ data: { ok: true, data: { added: true, count: 3 } } });
  const { user, invalidate } = renderDialog();
  await user.click(screen.getByRole("button", { name: "详情添加" }));
  expect(screen.getByRole("textbox", { name: "屏蔽词" })).toHaveProperty("value", "苹果 香蕉");
  await user.click(screen.getByRole("button", { name: "香蕉" }));
  expect(post).not.toHaveBeenCalled();
  expect(screen.getByRole("textbox", { name: "屏蔽词" })).toHaveProperty("value", "香蕉");
  await user.click(addButton("Bot"));
  await waitFor(() => expect(post).toHaveBeenCalledExactlyOnceWith("/inbound-filter/terms/append", { scope: "bot", id: 123456, word: "香蕉" }));
  await waitFor(() => expect(pushConsoleToast).toHaveBeenCalledWith("Bot 123456 已添加屏蔽词 · 共 3 条", "ok"));
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ["inbound-terms", "bot", 123456] });
  expect(screen.getByRole("textbox", { name: "屏蔽词" })).toHaveProperty("value", "香蕉");
  post.mockResolvedValueOnce({ data: { ok: true, data: { added: false, count: 5 } } });
  await user.click(addButton("群"));
  await waitFor(() => expect(post).toHaveBeenLastCalledWith("/inbound-filter/terms/append", { scope: "group", id: 654321, word: "香蕉" }));
  await waitFor(() => expect(pushConsoleToast).toHaveBeenCalledWith("群 654321 已存在此词 · 共 5 条", "ok"));
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ["group-configs"] });
});

it("protects the draft on network/unsupported endpoint errors and when the response is not confirmed", async () => {
  const post = vi.spyOn(http, "post")
    .mockRejectedValueOnce(Object.assign(new Error("Not Found"), { isAxiosError: true, response: { status: 404 } }))
    .mockRejectedValueOnce(new Error("Network error"))
    .mockResolvedValueOnce({ data: { ok: false } });
  const { user } = renderDialog();
  await user.click(screen.getByRole("button", { name: "详情添加" }));
  const input = screen.getByRole("textbox", { name: "屏蔽词" });
  await user.clear(input);
  await user.type(input, "custom-word");
  await user.click(addButton("群"));
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "当前 Bot 不支持快捷添加，请升级并重启 Bot；输入已保留");
  expect(input).toHaveProperty("value", "custom-word");
  await user.click(addButton("群"));
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("添加失败"));
  await user.click(addButton("群"));
  await waitFor(() => expect(post).toHaveBeenCalledTimes(3));
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("添加失败"));
  expect(input).toHaveProperty("value", "custom-word");
  expect(pushConsoleToast).not.toHaveBeenCalled();
});

it("requires 1–64 Unicode characters and closes on revocation of the preview", async () => {
  const post = vi.spyOn(http, "post");
  const { user, changeSource } = renderDialog();
  await user.click(screen.getByRole("button", { name: "详情添加" }));
  const input = screen.getByRole("textbox", { name: "屏蔽词" });
  await user.clear(input);
  expect(addButton("Bot").disabled).toBe(true);
  await user.click(input);
  await user.paste("😀".repeat(64));
  expect(addButton("Bot").disabled).toBe(false);
  await user.paste("😀");
  expect(addButton("Bot").disabled).toBe(true);
  expect(addButton("群").disabled).toBe(true);
  expect(post).not.toHaveBeenCalled();
  changeSource(null);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.queryByText("香蕉")).toBeNull();
});

it("does not derive a target from an anonymous ID and requires selection from a verified list", async () => {
  const post = vi.spyOn(http, "post").mockResolvedValue({ data: { ok: true, data: { added: true, count: 1 } } });
  const { user } = renderDialog({ botId: "b6c39345", groupId: null });
  await user.click(screen.getByRole("button", { name: "详情添加" }));
  expect(addButton("Bot").disabled).toBe(true);
  expect(addButton("群").disabled).toBe(true);
  await user.click(screen.getByRole("combobox", { name: "选择目标 Bot" }));
  await user.click(await screen.findByRole("option", { name: /345678/ }));
  expect(addButton("Bot").disabled).toBe(false);
  await user.click(screen.getByRole("combobox", { name: "选择目标群" }));
  await user.click(await screen.findByRole("option", { name: /测试群/ }));
  expect(addButton("群").disabled).toBe(false);
  expect(post).not.toHaveBeenCalled();
  await user.click(addButton("群"));
  await waitFor(() => expect(post).toHaveBeenCalledExactlyOnceWith("/inbound-filter/terms/append", { scope: "group", id: 234567, word: "苹果 香蕉" }));
});

it("deduplicates local word suggestions, excludes punctuation and does not transmit the source", () => {
  expect(filterTermCandidates("苹果，苹果 香蕉！apple APPLE")).toEqual(["苹果", "香蕉", "apple"]);
});
