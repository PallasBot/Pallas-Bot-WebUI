// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import StateBlock from "./StateBlock";
afterEach(cleanup);

it("announces loading, empty, and error states while allowing long text to wrap", () => {
  const error = new Error("long-identifier-".repeat(50));
  const { rerender } = render(<StateBlock loading error={error}>正常内容</StateBlock>);
  expect(screen.getByRole("status").getAttribute("aria-busy")).toBe("true");
  rerender(<StateBlock error={error}>正常内容</StateBlock>);
  expect(screen.getByRole("alert").textContent).toContain(error.message);
  expect(screen.getByRole("alert").className).toContain("overflow-wrap:anywhere");
  rerender(<StateBlock empty emptyText="暂无符合条件的记录">正常内容</StateBlock>);
  expect(screen.getByRole("status").textContent).toBe("暂无符合条件的记录");
  expect(screen.queryByText("正常内容")).toBeNull();
  rerender(<StateBlock>正常内容</StateBlock>);
  expect(screen.getByText("正常内容")).toBeTruthy();
});
