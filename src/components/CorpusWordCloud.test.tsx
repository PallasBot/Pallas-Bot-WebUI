// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CommunityCorpusHotData } from "@/api/pallasTypes";
import CorpusWordCloud from "./CorpusWordCloud";

const { community, local } = vi.hoisted(() => ({
  community: vi.fn(),
  local: vi.fn(),
}));
vi.mock("@/api/fullConsole", () => ({ fetchCommunityCorpusHot: community, fetchLocalCorpusHot: local }));

function hot(keywords: string): CommunityCorpusHotData {
  return { mode: "pool", period: "day", window_sec: 0, as_of: "", items: [
    { keywords, score: 123, answers: [{ answer_keywords: "", message: "回复示例", count: 4 }] },
  ] };
}

describe("CorpusWordCloud", () => {
  afterEach(() => {
    cleanup();
    vi.resetAllMocks();
  });

  it("keeps refresh busy until the current board settles and reports fallback data", async () => {
    const busy = vi.fn();
    community.mockResolvedValue({ ...hot("旧榜"), stale: true });
    render(<CorpusWordCloud onBusyChange={busy} reloadToken={1} />);
    await screen.findByText("旧榜");
    expect(busy.mock.calls.map(([value]) => value)).toEqual([true, false]);
    expect(screen.getByText(/上次成功/)).not.toBeNull();
  });

  it("does not replace the selected ranking when an older range returns last", async () => {
    let finish!: (data: CommunityCorpusHotData) => void;
    community.mockImplementation((tab) => tab === "fleet"
      ? new Promise<CommunityCorpusHotData>((resolve) => { finish = resolve; })
      : Promise.resolve(hot("共享第一")));
    const view = render(<CorpusWordCloud tab="fleet" showTabs={false} />);
    view.rerender(<CorpusWordCloud tab="pool" showTabs={false} />);
    const newer = await screen.findByRole("button", { name: /共享第一/ });
    await act(async () => { finish(hot("迟到的旧榜")); });
    expect(screen.queryByText("迟到的旧榜")).toBeNull();
    expect(newer.isConnected).toBe(true);
  });

  it("expands reply details beside a keyword without using community data on the local board", async () => {
    local.mockResolvedValue(hot("本机第一"));
    render(<CorpusWordCloud source="local" />);
    const list = await screen.findByRole("list", { name: "本机热词排名" });
    const keyword = within(list).getByRole("button", { name: /本机第一/ });
    fireEvent.click(keyword);
    expect(keyword.getAttribute("aria-expanded")).toBe("true");
    expect(within(list).getByText("回复示例")).not.toBeNull();
    expect(within(list).getByText("学习次数 4")).not.toBeNull();
    expect(community).not.toHaveBeenCalled();
    fireEvent.click(keyword);
    expect(within(list).queryByText("回复示例")).toBeNull();
  });

  it("identifies the offline ranking's data timestamp and rolling window rather than claiming live monthly rankings", async () => {
    community.mockResolvedValue({ ...hot("共享第一"), mode: "recent", period: "month", as_of: "2026-12-20T00:00:00Z" });
    render(<CorpusWordCloud tab="month" showTabs={false} />);
    await screen.findByRole("button", { name: /共享第一/ });
    expect(screen.getByText(/统计快照前 30 天/)).not.toBeNull();
    expect(screen.getByText(/榜单截至/)).not.toBeNull();
    expect(screen.getByText(/刷新不会重新计算/)).not.toBeNull();
  });
});
