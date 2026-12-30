// @vitest-environment jsdom

import { fireEvent, render, screen, within } from "@testing-library/react";
import { AudioLines, Cloud, HardDrive, Music2, Palette } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import MediaServiceOverview, { mediaServiceState } from "./MediaServiceOverview";

const state = { loading: false, error: false, starting: false };

describe("media service overview", () => {
  it.each([
    [{ loading: true }, "检查中"],
    [{ error: true, runtime: { running: true, health: { ok: true } } }, "未能读取状态"],
    [{ starting: true, runtime: { running: true, health: { ok: false } } }, "启动中"],
    [{ runtime: { layout: "docker", running: true, health: { ok: true } } }, "外部服务可连接"],
    [{ runtime: { layout: "remote", running: false, health: { ok: false } } }, "外部服务不可连接"],
    [{ runtime: { layout: "cloned", running: true, health: { ok: true } } }, "运行正常"],
    [{ runtime: { layout: "cloned", running: false, health: { ok: true } } }, "部分进程未就绪"],
    [{ runtime: { running: true, health: { ok: false } } }, "连接异常"],
    [{ runtime: { running: false, health: { ok: false } } }, "未运行"],
    [{ runtime: { layout: "missing", running: false, health: { ok: false } } }, "未发现媒体服务"],
    [{ runtime: { running: true } }, "连接状态未知"],
  ] as const)("reports %j as %s", (overrides, label) => {
    expect(mediaServiceState({ ...state, ...overrides }).label).toBe(label);
  });

  it("offers media assets and each function in separate groups even when the service is offline", () => {
    const onChoose = vi.fn();
    render(<MediaServiceOverview {...state} onChoose={onChoose}
      runtime={{ layout: "remote", health: { ok: false } }}
      asset={{ value: "assets", label: "媒体资产", lead: "素材", icon: HardDrive }}
      features={[
        { value: "sing", label: "唱歌", lead: "音色", icon: Music2 },
        { value: "tts", label: "牛牛说", lead: "语音", icon: AudioLines },
        { value: "draw", label: "画画", lead: "网关", icon: Palette },
        { value: "ncm", label: "点歌 · 网易云", lead: "账号", icon: Cloud },
      ]}
    />);
    expect(screen.getByRole("status").textContent).toContain("外部服务不可连接");
    const assets = within(screen.getByRole("region", { name: "模型与素材" }));
    const features = within(screen.getByRole("region", { name: "功能设置" }));
    expect(assets.getAllByRole("button")).toHaveLength(1);
    expect(features.getAllByRole("button")).toHaveLength(4);
    fireEvent.click(assets.getByRole("button", { name: /媒体资产/ }));
    fireEvent.click(features.getByRole("button", { name: /点歌/ }));
    expect(onChoose.mock.calls).toEqual([["assets"], ["ncm"]]);
  });

  it("shows real runtime endpoint, process count and callback alerts without leaking stale telemetry on error", () => {
    const view = render(<MediaServiceOverview
      {...state}
      onChoose={vi.fn()}
      runtime={{
        layout: "cloned",
        running: true,
        health: { ok: true },
        endpoint: { host: "127.0.0.1", port: 9099 },
        services: { api: { running: true }, media: { running: false } },
        callback: { aligned: false },
      }}
      asset={{ value: "assets", label: "媒体资产", lead: "素材", icon: HardDrive }}
      features={[{ value: "sing", label: "唱歌", lead: "音色", icon: Music2 }]}
    />);
    expect(screen.getByText("127.0.0.1:9099")).toBeTruthy();
    expect(screen.getByText("进程 1/2")).toBeTruthy();
    expect(screen.getByText("回调地址未对齐")).toBeTruthy();

    view.rerender(<MediaServiceOverview
      {...state}
      error
      onChoose={vi.fn()}
      runtime={{
        layout: "cloned",
        running: true,
        health: { ok: true },
        endpoint: { host: "127.0.0.1", port: 9099 },
        services: { api: { running: true } },
        callback: { aligned: false },
      }}
      asset={{ value: "assets", label: "媒体资产", lead: "素材", icon: HardDrive }}
      features={[{ value: "sing", label: "唱歌", lead: "音色", icon: Music2 }]}
    />);
    expect(screen.queryByText("127.0.0.1:9099")).toBeNull();
    expect(screen.queryByText("回调地址未对齐")).toBeNull();
  });
});
