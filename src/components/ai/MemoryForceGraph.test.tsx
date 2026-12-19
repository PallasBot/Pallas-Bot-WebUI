// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MemoryForceGraph from "./MemoryForceGraph";
import type { MemoryGraphLink, MemoryGraphNode } from "@/api/memoryGraphApi";

const nodes: MemoryGraphNode[] = [
  { id: "n1", label: "帕拉斯", kind: "bot", summary: "罗德岛" },
  { id: "n2", label: "老周", kind: "person", summary: "群友", is_speaker: true },
  { id: "n3", label: "明日方舟", kind: "concept" },
];
const edges: MemoryGraphLink[] = [
  { id: "e1", source: "n1", target: "n2", fact: "熟悉", weight: 1 },
  { id: "e2", source: "n2", target: "n3", fact: "喜欢", weight: 1 },
];

beforeEach(() => vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("MemoryForceGraph", () => {
  it("exposes a node legend and highlights the selected relationship with navigation", async () => {
    const user = userEvent.setup();
    render(<MemoryForceGraph nodes={nodes} edges={edges} />);
    expect(screen.getByLabelText("节点图例")).not.toBeNull();
    await user.click(screen.getByRole("button", { name: "查看节点：帕拉斯" }));
    const detail = screen.getByRole("region", { name: "节点详情" });
    expect(within(detail).getByText("熟悉")).not.toBeNull();
    expect(within(detail).queryByText("喜欢")).toBeNull();
    await user.click(within(detail).getByRole("button", { name: "定位老周" }));
    expect(screen.getByRole("button", { name: "查看节点：老周" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(detail).getByText("喜欢")).not.toBeNull();
    await user.click(within(detail).getByRole("button", { name: "取消选中" }));
    expect(screen.queryByRole("region", { name: "节点详情" })).toBeNull();
  });

  it("matches node summaries and lets search results select and center a node", async () => {
    const user = userEvent.setup();
    render(<MemoryForceGraph nodes={nodes} edges={edges} />);
    await user.type(screen.getByRole("searchbox", { name: "搜索图谱节点" }), "群友");
    expect(screen.getByRole("status").textContent).toBe("匹配 1 个节点");
    await user.click(within(screen.getByLabelText("匹配的节点")).getByRole("button", { name: "老周" }));
    expect(screen.queryByLabelText("匹配的节点")).toBeNull();
    expect(screen.getByRole("button", { name: "查看节点：老周" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("region", { name: "节点详情" }).textContent).toContain("发言者");
    await user.click(screen.getByRole("button", { name: "清除搜索" }));
    expect(screen.queryByRole("status")).toBeNull();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("region", { name: "节点详情" })).toBeNull();
  });

  it("keeps the zoom reset available and does not scale label typography", async () => {
    const user = userEvent.setup();
    render(<MemoryForceGraph nodes={[nodes[0]]} edges={[]} />);
    const graph = screen.getByRole("group", { name: "记忆关系图" });
    const initial = graph.querySelector("text")?.getAttribute("class");
    await user.click(screen.getByRole("button", { name: "放大" }));
    expect(screen.getByText("125%")).not.toBeNull();
    expect(graph.querySelector("text")?.getAttribute("class")).toBe(initial);
    await user.click(screen.getByRole("button", { name: "重置缩放" }));
    expect(screen.getByText("100%")).not.toBeNull();
  });

  it("preserves the empty state", () => {
    render(<MemoryForceGraph nodes={[]} edges={[]} />);
    expect(screen.getByText(/当前范围没有可显示的节点/)).not.toBeNull();
    expect(screen.queryByRole("group", { name: "记忆关系图" })).toBeNull();
  });
});
