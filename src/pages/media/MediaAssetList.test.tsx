// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import MediaAssetList from "./MediaAssetList";

afterEach(cleanup);

it("filters missing and unknown assets without changing download scope", async () => {
  const user = userEvent.setup();
  const download = vi.fn();
  render(<MediaAssetList data={{ download_allowed: true, assets: {
    complete: { ready: true }, pending: { ready: false, path: "/models/VOICE" }, uncertain: {},
  } }} busy={false} onDownload={download} onDelete={vi.fn()} />);
  await user.click(screen.getByRole("button", { name: /未就绪及未知/ }));
  expect(screen.queryByText("complete")).toBeNull();
  expect(screen.getByText("uncertain")).toBeTruthy();
  await user.type(screen.getByRole("searchbox"), "voice");
  expect(screen.queryByText("uncertain")).toBeNull();
  await user.click(screen.getByRole("button", { name: "下载" }));
  expect(download).toHaveBeenCalledWith(["pending"]);
  await user.click(screen.getByRole("button", { name: "下载全部" }));
  expect(download).toHaveBeenLastCalledWith(undefined);
  await user.click(screen.getByRole("button", { name: "清除搜索" }));
  expect(screen.getByText("uncertain")).toBeTruthy();
  expect(screen.queryByText("complete")).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("searchbox"));
});

it("keeps restricted asset actions disabled", () => {
  render(<MediaAssetList data={{ delete_allowed: false, assets: { model: { ready: true } } }}
    busy={false} onDownload={vi.fn()} onDelete={vi.fn()} />);
  for (const name of ["下载", "下载全部", "删除"]) {
    expect(screen.getByRole("button", { name }).hasAttribute("disabled")).toBe(true);
  }
});
