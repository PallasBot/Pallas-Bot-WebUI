// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { CrossGroupReplyEvidence } from "./GroupExpressionLearningCard";
import { JargonEvidenceList } from "./JargonReviewPanel";
import type { GroupExpressionView } from "@/utils/groupExpressionModel";

afterEach(cleanup);

it("shows profile evidence in compact named groups without a second disclosure or clipped values", () => {
  const data = {
    meta: { windowHours: "24 小时", updatedAt: "昨天" },
    summary: { length: "适中", rhythm: "节奏以单条为主（80%）", sample: "已整理 4 组语义样本" },
    sampleGroup: [["样本数", "12"], ["活跃时段每小时消息", "138"]],
    replyShape: [["每段字数", "约 20 字，偶尔到 123"]],
    lowSample: true,
  } as GroupExpressionView;
  const view = render(<CrossGroupReplyEvidence data={data} />);
  expect(within(screen.getByRole("region", { name: "样本规模" })).getByText("138")).not.toBeNull();
  expect(within(screen.getByRole("region", { name: "回复形态" })).getByText("约 20 字，偶尔到 123")).not.toBeNull();
  expect(screen.getByText("节奏以单条为主（80%）")).not.toBeNull();
  expect(screen.getByText("样本较少，画像仅供参考。")).not.toBeNull();
  expect(view.container.querySelector("details")).toBeNull();
});

it("separates each quote from provenance and discloses the preview limit", () => {
  const evidence = Array.from({ length: 6 }, (_, i) => ({ message_id: i + 1, text: `上下文 ${i + 1}`, group_id: i === 5 ? 0 : 303 }));
  const view = render(<JargonEvidenceList evidence={evidence} entryGroup={404} />);
  expect(screen.getByText("证据 6 条").tagName).toBe("SUMMARY");
  expect(view.container.querySelector("details")?.open).toBe(false);
  view.container.querySelector("details")!.open = true;
  expect(screen.getByText("显示最近载入的 5 条。")).not.toBeNull();
  const rows = within(screen.getByRole("list", { name: "聊天证据" })).getAllByRole("listitem");
  expect(rows).toHaveLength(5);
  expect(within(rows[4]).getByText("上下文 6").tagName).toBe("BLOCKQUOTE");
  expect(within(rows[4]).getByText("群 404")).not.toBeNull();
  expect(within(rows[4]).getByText("消息 6")).not.toBeNull();
});

it("does not add an empty jargon evidence control", () => {
  render(<JargonEvidenceList evidence={[]} entryGroup={404} />);
  expect(screen.queryByText(/证据/)).toBeNull();
});
