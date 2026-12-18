// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { pluginThumbnailUrl } from "./pluginIconUrl";

describe("plugin thumbnail URLs", () => {
  it("requests 128px for a local plugin PNG and preserves source revision", () => {
    const src = "/pallas/plugin-assets/pb_core/assets/cover.png?pb_icon_v=updated";
    expect(pluginThumbnailUrl(src)).toBe(src + "&pb_thumb=128");
  });

  it("uses the explicit cover tier and replaces an old thumbnail parameter", () => {
    const src = "/pallas/store-assets/cover/official-plugin.jpg?pb_thumb=128&v=3";
    expect(pluginThumbnailUrl(src, 384)).toBe("/pallas/store-assets/cover/official-plugin.jpg?pb_thumb=384&v=3");
    const local = new URL("/pallas/store-assets/avatar/official-plugin.webp", window.location.href).href;
    expect(pluginThumbnailUrl(local)).toBe(local + "?pb_thumb=128");
  });

  it.each([
    "https://example.test/pallas/plugin-assets/pb_core/assets/cover.png",
    "//example.test/pallas/store-assets/cover/plugin.png",
    "/pallas/assets/brand-avatar.png",
    "/pallas/plugin-assets/a/assets/cover.svg",
    "/pallas/store-assets/cover/a.gif",
    "/pallas/store-assets/readme/community-a.md",
  ])("leaves unrelated or unsupported assets unchanged: %s", (url) => {
    expect(pluginThumbnailUrl(url)).toBe(url);
  });
});
