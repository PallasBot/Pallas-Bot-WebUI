import { describe, expect, it } from "vitest";
import { installBytes, planBlockers, planSummary } from "./mediaInstallPlan";
import type { AiInstallPlan } from "@/api/console";
const plan: AiInstallPlan = { plan_id: "p", expires_at: 1900000000, steps: [], blocked_reasons: [], starts_runtime: true, selected_capabilities: ["tts"], device: "cpu", download_bytes: null, disk_bytes: 0, extension_action: "prepare", restart_scope: "runtime" };
describe("安装计划", () => {
  it("distinguishes unknown, zero and real binary sizes", () => {
    expect(installBytes(null)).toBe("未知"); expect(installBytes(0)).toBe("0 B"); expect(installBytes(1024 ** 3)).toBe("1 GiB");
  });
  it("shows selected capability, device, actual nullable size, extension and restart scope", () => {
    const text = planSummary(plan, { action: "bootstrap", use_gpu: true, prepare_capabilities: ["sing", "tts"] }).join("\n");
    expect(text).toContain("牛牛说；设备：CPU"); expect(text).not.toContain("唱歌"); expect(text).toContain("预计下载：未知；磁盘峰值：0 B"); expect(text).toContain("仅媒体服务"); expect(text).toContain("不自动重启 Bot");
  });
  it("shows controlled repairs for blocking preflight rows", () => {
    expect(planBlockers({ ...plan, blocked_reasons: ["磁盘不足"], preflight: [{ id: "disk", label: "磁盘", status: "failed", reason: "容量不足", required: true, action: "free_disk" }] })).toEqual(["磁盘不足", "磁盘：容量不足；在目标磁盘释放空间后重试"]);
  });
});
