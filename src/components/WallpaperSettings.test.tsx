// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it } from "vitest";
import WallpaperSettings from "./WallpaperSettings";
import ConsoleWallpaper from "@/layout/ConsoleWallpaper";
import { readWallpaperSnapshot, parseWallpaperSnapshot, writeWallpaper } from "@/theme/wallpaperPrefs";

const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=";
beforeEach(() => localStorage.clear());
afterEach(cleanup);
it("renders no background until enabled and removes it live when reset", () => {
  const { container } = render(<><WallpaperSettings /><ConsoleWallpaper /></>);
  expect(container.querySelector(".console-wallpaper")).toBeNull();
  expect(screen.getByRole("button", {name:"清除背景"}).hasAttribute("disabled")).toBe(true);
  cleanup();
  writeWallpaper({ image: png });
  const view = render(<><WallpaperSettings /><ConsoleWallpaper /></>);
  expect(view.container.querySelector(".console-wallpaper img")?.getAttribute("src")).toBe(png);
  fireEvent.click(screen.getByRole("button", {name:"完整显示"}));
  expect(parseWallpaperSnapshot(readWallpaperSnapshot()).fit).toBe("contain");
  fireEvent.change(screen.getByRole("slider", {name:/图片模糊/}), {target:{value:"48"}});
  expect(parseWallpaperSnapshot(readWallpaperSnapshot()).blur).toBe(48);
  expect(view.container.querySelector<HTMLImageElement>(".console-wallpaper img")?.style.filter).toBe("blur(48px)");
  fireEvent.change(screen.getByRole("slider", {name:/主题遮罩/}), {target:{value:"91"}});
  expect(parseWallpaperSnapshot(readWallpaperSnapshot()).scrim).toBe(91);
  fireEvent.change(screen.getByRole("slider", {name:/主题遮罩/}), {target:{value:"0"}});
  expect(parseWallpaperSnapshot(readWallpaperSnapshot()).scrim).toBe(0);
  expect((view.container.querySelector(".console-wallpaper") as HTMLElement).style.getPropertyValue("--wallpaper-scrim")).toBe("0%");
  fireEvent.change(screen.getByRole("slider", {name:/主题遮罩/}), {target:{value:"100"}});
  expect(parseWallpaperSnapshot(readWallpaperSnapshot()).scrim).toBe(100);
  fireEvent.click(screen.getByRole("button", {name:"清除背景"}));
  expect(view.container.querySelector(".console-wallpaper")).toBeNull();
});

it("uses built-in gradients without image storage and can return to the default", () => {
  const view = render(<><WallpaperSettings /><ConsoleWallpaper /></>);
  fireEvent.click(screen.getByRole("button", {name:"冰雾"}));
  expect(view.container.querySelector(".console-wallpaper")?.getAttribute("data-preset")).toBe("ice");
  expect(parseWallpaperSnapshot(readWallpaperSnapshot()).image).toBe("");
  fireEvent.click(screen.getByRole("button", {name:"无背景"}));
  expect(view.container.querySelector(".console-wallpaper")).toBeNull();
});
