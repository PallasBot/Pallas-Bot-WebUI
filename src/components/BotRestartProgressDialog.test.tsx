// @vitest-environment jsdom
import { cleanup, render, screen, act } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import BotRestartProgressDialog from "@/components/BotRestartProgressDialog";
import { resetBotRestartSession, syncRestartSession } from "@/state/botRestartSession";

afterEach(() => { cleanup(); resetBotRestartSession(); });

it("keeps the desktop-style orbit decorative and the restart progress unknown until actual recovery", () => {
  syncRestartSession({ open: true, busy: true, phase: "scheduled", progressPercent: 60 });
  render(<BotRestartProgressDialog />);
  const dialog = screen.getByRole("dialog", { name: "正在重启 Bot" });
  const orbit = dialog.querySelector(".operation-progress-dialog__orbit");
  expect(orbit?.getAttribute("aria-hidden")).toBe("true");
  expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBeNull();
  expect(screen.queryByRole("button", { name: "关闭" })).toBeNull();

  // The orbit must not restart or disappear simply because the waiting substage changes.
  act(() => syncRestartSession({ phase: "disconnecting" }));
  expect(dialog.querySelector(".operation-progress-dialog__orbit")).toBe(orbit);
  act(() => syncRestartSession({ phase: "reconnecting" }));
  expect(dialog.querySelector(".operation-progress-dialog__orbit")).toBe(orbit);
  act(() => syncRestartSession({ phase: "online", busy: false }));
  expect(screen.getByRole("dialog", { name: "Bot 已恢复在线" }).querySelector(".operation-progress-dialog__orbit")).toBeNull();
  expect(screen.queryByRole("progressbar")).toBeNull();
  expect(screen.getAllByText("已完成")).toHaveLength(3);
  expect(screen.getByRole("button", { name: "关闭" })).toBeTruthy();
});

it.each(["timeout", "failed"] as const)("preserves the terminal %s message and stops motion", phase => {
  syncRestartSession({ open: true, busy: false, phase, err: "请检查进程日志" });
  render(<BotRestartProgressDialog />);
  const dialog = screen.getByRole("dialog");
  expect(dialog.querySelector(".operation-progress-dialog__orbit")).toBeNull();
  expect(screen.queryByRole("progressbar")).toBeNull();
  expect(screen.getByRole("alert").textContent).toContain("请检查进程日志");
  expect(screen.getByRole("button", { name: "关闭" })).toBeTruthy();
});
