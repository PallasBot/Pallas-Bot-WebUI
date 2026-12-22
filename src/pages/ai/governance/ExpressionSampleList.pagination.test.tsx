// @vitest-environment jsdom
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import ExpressionSampleList from "./ExpressionSampleList";
import type { SemanticStyleExampleData } from "@/api/pallasTypes";

afterEach(cleanup);
const items = Array.from({ length: 15 }, (_, i) => ({
  example_id: String(i),
  trigger_text: "前句" + i,
  reply_text: "接话" + i,
  label: { interaction_actions: [], semantic_relations: [], forms: [] },
} as unknown as SemanticStyleExampleData));
const props = {
  label: "样本",
  scope: { botId: 1, groupId: 2, scene: "group" },
  actions: { openEdit: vi.fn(), openDelete: vi.fn() },
};

it("keeps pagination reachable after choosing a smaller page size and filtering", () => {
  const { rerender } = render(<ExpressionSampleList {...props} items={items} />);
  expect(screen.getAllByRole("listitem")).toHaveLength(12);
  fireEvent.keyDown(screen.getByRole("combobox", { name: "每页条数" }), { key: "Enter" });
  fireEvent.click(screen.getByRole("option", { name: "4" }));
  expect(screen.getAllByRole("listitem")).toHaveLength(4);
  rerender(<ExpressionSampleList {...props} items={items.slice(0, 8)} query="前句" />);
  expect(screen.getAllByRole("listitem")).toHaveLength(4);
  fireEvent.click(screen.getByRole("button", { name: "下一页" }));
  expect(screen.getAllByRole("listitem")).toHaveLength(4);
  expect(screen.getByText("接话7")).toBeTruthy();
  // Deleting all records on the second page returns to the first, but does not
  // lose the user's page-size selector.
  rerender(<ExpressionSampleList {...props} items={items.slice(0, 3)} query="前句" />);
  expect(screen.getAllByRole("listitem")).toHaveLength(3);
  expect(screen.getByRole("combobox", { name: "每页条数" }).textContent).toContain("4");
  expect(screen.queryByRole("button", { name: "下一页" })).toBeNull();
  fireEvent.keyDown(screen.getByRole("combobox", { name: "每页条数" }), { key: "Enter" });
  fireEvent.click(screen.getByRole("option", { name: "12" }));
  expect(screen.queryByRole("combobox", { name: "每页条数" })).toBeNull();
});
