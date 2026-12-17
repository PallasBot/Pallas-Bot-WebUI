import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import StatusTone from "@/components/StatusTone";

describe("StatusTone", () => {
  it("用共享 Badge 表达连接、断开与探测状态", () => {
    const connected = renderToStaticMarkup(createElement(StatusTone, { ok: true, showDot: true }));
    const disconnected = renderToStaticMarkup(createElement(StatusTone, { ok: false }));
    const pending = renderToStaticMarkup(createElement(StatusTone, { pending: true }));

    expect(connected).toContain("badge--success");
    expect(connected).toContain("status-tone__dot");
    expect(disconnected).toContain("badge--neutral");
    expect(pending).toContain("badge--pending");
    expect(pending).toContain('aria-busy="true"');
  });
  it("在线用细边框和圆点，离线与探测保持不同色调", () => {
    const render = (props: Parameters<typeof StatusTone>[0]) =>
      renderToStaticMarkup(createElement(StatusTone, { presentation: "outline", ...props }));

    const connected = render({ ok: true, okLabel: "API 已连接" });
    expect(connected).toContain("status-tone--connected");
    expect(connected).toContain("API 已连接");
    expect(connected).toContain('aria-hidden="true"');
    expect(connected).toContain("badge--outline");

    const offline = render({ offLabel: "连接状态未知" });
    expect(offline).toContain("badge--warning");
    expect(offline).toContain("连接状态未知");
    expect(offline).not.toContain("status-tone--connected");

    const pending = render({ ok: true, pending: true });
    expect(pending).toContain("badge--pending");
    expect(pending).toContain('aria-busy="true"');
    expect(pending).not.toContain("status-tone--connected");
  });
});
