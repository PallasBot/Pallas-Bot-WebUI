// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import TaskProgressTrack from "@/components/TaskProgressTrack";

afterEach(cleanup);

it("represents zero, partial and completed known work without an artificial minimum", () => {
  const view = render(<TaskProgressTrack label="下载进度" value={0} />);
  const bar = screen.getByRole("progressbar", { name: "下载进度" });
  expect(bar.getAttribute("aria-valuenow")).toBe("0");
  expect((bar.firstElementChild as HTMLElement).style.width).toBe("0%");
  view.rerender(<TaskProgressTrack label="下载进度" value={2} />);
  expect(bar.getAttribute("aria-valuenow")).toBe("2");
  expect((bar.firstElementChild as HTMLElement).style.width).toBe("2%");
  view.rerender(<TaskProgressTrack label="下载进度" value={105} />);
  expect(bar.getAttribute("aria-valuenow")).toBe("100");
  expect((bar.firstElementChild as HTMLElement).style.width).toBe("100%");
});

it("keeps unknown and invalid percentages indeterminate", () => {
  const view = render(<TaskProgressTrack label="等待上线" />);
  const bar = screen.getByRole("progressbar", { name: "等待上线" });
  expect(bar.getAttribute("aria-valuenow")).toBeNull();
  expect((bar.firstElementChild as HTMLElement).style.width).toBe("");
  view.rerender(<TaskProgressTrack label="等待上线" value={Number.NaN} />);
  expect(bar.getAttribute("aria-valuenow")).toBeNull();
});
