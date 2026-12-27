// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { JargonEvidenceList } from "./JargonReviewPanel";

afterEach(cleanup);

it("separates each quote from provenance and discloses the preview limit", () => {
  const evidence = Array.from({ length: 6 }, (_, i) => ({ message_id: i + 1, text: `上下文 ${i + 1}`, group_id: i === 5 ? 0 : 303 }));
  const view = render(<JargonEvidenceList evidence={evidence} entryGroup={404} />);
  expect(screen.getByText("证据 6 条").tagName).toBe("SUMMARY");
  expect(view.container.querySelector("details")?.open).toBe(false);
  view.container.querySelector("details")!.open = true;
  expect(screen.getByText("显示最近载入的 5 条")).not.toBeNull();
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
