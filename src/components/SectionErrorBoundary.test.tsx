// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SectionErrorBoundary } from "./SectionErrorBoundary";

it("keeps siblings mounted and retries only the failed visualization", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  let broken = true;
  function Chart() {
    if (broken) throw new Error("broken series");
    return <div>趋势图</div>;
  }
  try {
    render(<><input aria-label="筛选" /><SectionErrorBoundary><Chart /></SectionErrorBoundary></>);
    const filter = screen.getByRole("textbox");
    expect(screen.getByRole("alert").textContent).toContain("重试");
    broken = false;
    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    expect(screen.getByText("趋势图")).toBeTruthy();
    expect(screen.getByRole("textbox")).toBe(filter);
  } finally {
    log.mockRestore();
  }
});
