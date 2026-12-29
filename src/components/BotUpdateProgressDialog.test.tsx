// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import BotUpdateProgressDialog, { completedBotUpdate, updateProgressEvent, type BotUpdateProgress } from "@/components/BotUpdateProgressDialog";

afterEach(cleanup);
const installing: BotUpdateProgress = { stage: "installing", restart: true, message: "应用更新", percent: 60 };

it("uses actual installation progress but no made-up activation percentage", () => {
  const view = render(<BotUpdateProgressDialog progress={installing} onClose={vi.fn()} />);
  expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("60");
  expect(screen.getByRole("dialog").querySelector(".operation-progress-dialog__orbit")).toBeNull();
  const waiting = updateProgressEvent(installing, { phase: "restarting", percent: 99, message: "等待上线" });
  view.rerender(<BotUpdateProgressDialog progress={waiting} onClose={vi.fn()} />);
  expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBeNull();
  expect(screen.getByRole("dialog").querySelector(".operation-progress-dialog__orbit")).not.toBeNull();
  expect(screen.getByText("等待 Bot 重新连接").closest("li")?.dataset.stepState).toBe("active");
  expect(screen.getByText("应用更新", { selector: "li span" }).closest("li")?.dataset.stepState).toBe("done");
});

it("does not mark unknown or interrupted connection as failed", () => {
  const waiting = updateProgressEvent(installing, { phase: "restarting", percent: 0, message: "等待上线" });
  const recovered = updateProgressEvent(waiting, { phase: "recovering", percent: 60, message: "恢复连接" });
  expect(recovered.stage).toBe("restarting");
  expect(recovered.percent).toBeUndefined();
  const unconfirmed = completedBotUpdate(waiting, { type: "complete", result: { restart_scheduled: false } });
  expect(unconfirmed.outcome).toBe("uncertain");
  render(<BotUpdateProgressDialog progress={unconfirmed} onClose={vi.fn()} />);
  expect(screen.getByText("等待 Bot 重新连接").closest("li")?.dataset.stepState).toBe("uncertain");
  expect(screen.getByRole("button", { name: "关闭" })).toBeTruthy();
});

it("marks all four stages complete only after confirmed activation", () => {
  const result = completedBotUpdate(installing, { type: "complete", result: { activation: "online", tag: "v1", restart_scheduled: true } });
  expect(result.outcome).toBe("done");
  render(<BotUpdateProgressDialog progress={result} onClose={vi.fn()} />);
  expect(screen.getAllByText("已完成")).toHaveLength(4);
  expect(screen.queryByRole("progressbar")).toBeNull();
});

it("manual update completion does not claim a restart", () => {
  const result = completedBotUpdate({ ...installing, restart: false }, { type: "complete", result: {} });
  render(<BotUpdateProgressDialog progress={result} onClose={vi.fn()} />);
  expect(screen.getAllByText("已完成")).toHaveLength(2);
  expect(screen.queryByText("等待 Bot 重新连接")).toBeNull();
});
