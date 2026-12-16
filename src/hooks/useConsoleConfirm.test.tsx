// @vitest-environment jsdom
import { useState } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";
import { useConsoleConfirm } from "./useConsoleConfirm";

function Example() {
  const { confirm, confirmDialog } = useConsoleConfirm();
  const [result, setResult] = useState("");
  return <>
    <button onClick={async () => {
      setResult(await confirm({ title: "应用更改", subtitle: "继续？", confirmLabel: "确定" }) ? "开始执行" : "已取消");
    }}>打开确认框</button>
    <output>{result}</output>
    {confirmDialog}
  </>;
}

afterEach(cleanup);

it("accepts the action and removes the confirmation and overlay before the operation finishes", async () => {
  const user = userEvent.setup();
  render(<Example />);
  await user.click(screen.getByRole("button", { name: "打开确认框" }));
  expect(screen.getByRole("alertdialog")).not.toBeNull();
  await user.click(screen.getByRole("button", { name: "确定" }));
  expect(screen.getByText("开始执行")).not.toBeNull();
  expect(screen.queryByRole("alertdialog", { hidden: true })).toBeNull();
  expect(document.querySelector(".ui-surface-dialog-overlay")).toBeNull();
  await user.click(screen.getByRole("button", { name: "打开确认框" }));
  expect(screen.getByRole("alertdialog")).not.toBeNull();
});

it("restores keyboard focus on cancellation without accepting the action", async () => {
  const user = userEvent.setup();
  render(<Example />);
  const trigger = screen.getByRole("button", { name: "打开确认框" });
  await user.click(trigger);
  await user.keyboard("{Escape}");
  expect(screen.getByText("已取消")).not.toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(trigger));
});
