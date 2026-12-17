// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import PrefsFontStatus from "./PrefsFontStatus";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, "fonts");
});

it("recognizes the bundled font", async () => {
  Object.defineProperty(document, "fonts", { configurable: true, value: { load: async () => [{}] } });
  render(<PrefsFontStatus />);
  expect(await screen.findByText("WebUI 已加载")).toBeTruthy();
});

it("links to Xiaomi and rechecks local availability", async () => {
  const load = vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValueOnce({});
  vi.stubGlobal("FontFace", class { load = load; });
  render(<PrefsFontStatus />);
  expect(await screen.findByText("当前字体：系统默认字体")).toBeTruthy();
  expect(screen.getByRole("link", { name: "前往官网下载" }).getAttribute("href"))
    .toBe("https://hyperos.mi.com/font/zh/download/");
  fireEvent.click(screen.getByRole("button", { name: "重新检测" }));
  expect(await screen.findByText("本机可用")).toBeTruthy();
});
