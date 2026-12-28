// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { DrawBreakdownTable } from "./AiStatisticsDetailCards";

it("keeps draw counts and success rate in narrow cards alongside the desktop table", () => {
  render(<DrawBreakdownTable title="出图" emptyText="暂无" rows={[
    { key: "model-a", okCount: 3, failCount: 1, imageCount: 6, costTotal: 0 },
  ]} />);
  const card = screen.getByRole("listitem");
  expect(card.closest("ul")?.classList.contains("sm:hidden")).toBe(true);
  for (const text of ["model-a", "成功 3", "失败 1", "6 张", "75.0%"]) expect(card.textContent).toContain(text);
  expect(screen.getByRole("table").closest(".hidden")).toBeTruthy();
});
