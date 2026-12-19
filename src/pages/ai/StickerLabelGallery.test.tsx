// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import StickerLabelGallery from "./StickerLabelGallery";
import AiStickerLabelsPage from "./AiStickerLabelsPage";
import { MemoryRouter } from "react-router-dom";

const api = vi.hoisted(() => ({ items: vi.fn(), preview: vi.fn(), manage: vi.fn(), overview: vi.fn() }));
vi.mock("@/api/stickerLabels", () => ({
  fetchStickerLabelItems: api.items,
  fetchStickerLabelPreview: api.preview,
}));

vi.mock("@/api/console", () => ({ postLlmStickerLabelManage: api.manage, fetchLlmStickerLabelOverview: api.overview }));

const item = {
  content_hash: "a".repeat(64), kind: "sticker", description: "表示赞同", confidence: 0.78,
  needs_review: true, has_preview: false, emotions: ["高兴"], usage: ["庆祝进度"],
};

beforeEach(() => {
  api.items.mockReset();
  api.overview.mockReset().mockResolvedValue(null);
  api.preview.mockReset();
  api.manage.mockReset().mockResolvedValue({ cleared: true });
  api.items.mockResolvedValue({ items: [item], has_more: true });
});
afterEach(cleanup);

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><StickerLabelGallery /></QueryClientProvider>);
  return userEvent.setup();
}

it("keeps queue actions collapsed and exposes every reported failure on demand", async () => {
  const client = new QueryClient();
  const user = userEvent.setup();
  api.overview.mockResolvedValue({
    labels: { total: 30, sticker: 20, not_sticker: 10, low_confidence: 2, current_version: 28 },
    vision: { requests: 7, selected: 3, no_match: 4, skipped: 2, failed: 0 }, send_hits: 1,
    jobs: { pending: 1, failed: 4, recent_errors: [1, 2, 3, 4].map(id => ({
      job_id: String(id), error: `任务 ${id} 超时`, state: "failed", created_at: 1700000000,
    })) },
  });
  render(<QueryClientProvider client={client}><MemoryRouter><AiStickerLabelsPage /></MemoryRouter></QueryClientProvider>);
  const toggle = await screen.findByText("统计与管理");
  expect(toggle.closest("details")?.open).toBe(false);
  await user.click(toggle);
  expect(screen.getByText("使用当前规则").parentElement?.textContent).toContain("28 条");
  expect(screen.getByText("视觉模型调用").parentElement?.textContent).toContain("7 次");
  expect(screen.getByText("成功发送").parentElement?.textContent).toContain("1 次");
  expect(screen.getByRole("button", { name: "暂停按需标注" })).toBeTruthy();
  await user.click(screen.getByText(/最近失败/));
  expect(screen.getByText("任务 4 超时")).toBeTruthy();
  expect(api.manage).not.toHaveBeenCalled();
});

it("shows the real label, leaves uncached pictures unavailable and exposes detail", async () => {
  const user = setup();
  const card = await screen.findByRole("button", { name: "查看标签：表示赞同" });
  expect(card.textContent).toContain("78%");
  expect(card.textContent).toContain("无可用预览");
  expect(api.preview).not.toHaveBeenCalled();
  await user.click(card);
  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getByText("庆祝进度", { exact: false })).not.toBeNull();
});

it("sends only supported filters and resets pagination when searching", async () => {
  const user = setup();
  await user.click(await screen.findByRole("button", { name: "下一页" }));
  await waitFor(() => expect(api.items).toHaveBeenLastCalledWith(
    { status: "sticker", q: "", limit: 12, offset: 12 }, expect.anything(),
  ));
  const filters = screen.getByRole("tablist", { name: "表情标签筛选" });
  expect(filters.classList.contains("seg-tabs--inset")).toBe(true);
  expect(within(filters).getByRole("tab", { name: "表情", selected: true })).toBeTruthy();
  const review = within(filters).getByRole("tab", { name: "待复核" });
  await user.click(review);
  expect(review.getAttribute("aria-selected")).toBe("true");
  await user.type(screen.getByRole("searchbox", { name: "搜索表情标签" }), "赞同");
  expect(screen.queryByRole("button", { name: "搜索" })).toBeNull();
  await waitFor(() => expect(api.items).toHaveBeenLastCalledWith(
    { status: "review", q: "赞同", limit: 12, offset: 0 }, expect.anything(),
  ));
});

it("clears only the chosen label after confirmation, without deleting an image", async () => {
  const user = setup();
  await user.click(await screen.findByRole("button", { name: "查看标签：表示赞同" }));
  const dialog = screen.getByRole("dialog");
  await user.click(within(dialog).getByRole("button", { name: "清除错误标注" }));
  expect(within(dialog).getByText("仅清除识别结果，不删除原图，之后仍可重新标注")).not.toBeNull();
  expect(api.manage).not.toHaveBeenCalled();
  await user.click(within(dialog).getByRole("button", { name: "确认清除" }));
  await waitFor(() => expect(api.manage).toHaveBeenCalledExactlyOnceWith({
    action: "clear", contentHash: item.content_hash,
  }));
});


it("supports keyboard operation of the shared compact filter tabs", async () => {
  const user = setup();
  const selected = await screen.findByRole("tab", { name: "表情", selected: true });
  selected.focus();
  await user.keyboard("{ArrowLeft}");
  expect(screen.getByRole("tab", { name: "待复核", selected: true })).toBeTruthy();
  await waitFor(() => expect(api.items).toHaveBeenLastCalledWith(
    { status: "review", q: "", limit: 12, offset: 0 }, expect.anything(),
  ));
});

it("refreshes both the gallery and overview through the single page action", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const user = userEvent.setup();
  render(<QueryClientProvider client={client}><MemoryRouter><AiStickerLabelsPage /></MemoryRouter></QueryClientProvider>);
  api.items.mockImplementation(async ({ offset }: {offset: number}) => ({
    items: offset === 0 ? [item] : [], has_more: offset === 0,
  }));
  await user.click(await screen.findByRole("button", { name: "下一页" }));
  await waitFor(() => expect(api.items).toHaveBeenCalledWith(
    {status: "sticker", q: "", limit: 12, offset: 12}, expect.anything(),
  ));
  expect(await screen.findByRole("button", {name: "查看标签：表示赞同"})).toBeTruthy();
  expect(screen.queryByRole("button", {name: "刷新图库"})).toBeNull();
  const galleryCount = api.items.mock.calls.length;
  const overviewCount = api.overview.mock.calls.length;
  await user.click(screen.getByRole("button", {name: "刷新"}));
  await waitFor(() => expect(api.items.mock.calls.length).toBeGreaterThan(galleryCount));
  await waitFor(() => expect(api.overview.mock.calls.length).toBeGreaterThan(overviewCount));
  await waitFor(() => expect(api.items).toHaveBeenLastCalledWith(
    {status: "sticker", q: "", limit: 12, offset: 0}, expect.anything(),
  ));
});
