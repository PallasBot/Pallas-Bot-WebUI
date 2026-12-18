import { describe, expect, it } from "vitest";
import { installBytes, planBlockers, planSummary, redisSummary } from "./mediaInstallPlan";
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

describe("专用 Redis", () => {
  it.each([
    ["external", "外部 Redis"],
    ["will_create", "将创建专用 Redis"],
    ["managed", "已托管 Redis"],
    ["needs_recheck", "Redis 需要复检"],
    ["external_required", "需要外部 Redis"],
    ["future_source", "Redis 需要复检"],
  ])("shows controlled source %s without unrecognized data", (source, label) => {
    const redis = { source, reason_code: "redis://secret:credential@host:6379", package_version: "redis://user:password@host" };
    const summary = planSummary({ ...plan, redis } as AiInstallPlan, { action: "bootstrap" }).join("\n");
    expect(summary).toContain(label);
    expect(summary).not.toContain("secret");
    expect(summary).not.toContain("password");
  });
  it("shows validated package version only for managed Redis, retains old Bot behavior", () => {
    const summary = planSummary({ ...plan, redis: {source:"will_create", reason_code:"", package_version:"8.0.2-3+deb13u3"}} as AiInstallPlan, {action:"bootstrap"}).join("\n");
    expect(summary).toContain("8.0.2-3+deb13u3");
    expect(planSummary(plan,{action:"bootstrap"}).join("\n")).not.toContain("Redis");
  });
});

it("shows controlled Redis restart and stale plan instructions", () => {
  expect(redisSummary({source:"managed",reason_code:"redis_managed_restart",package_version:null})).toContain("需要恢复启动既有专用实例");
  expect(redisSummary({source:"needs_recheck",reason_code:"redis_plan_stale",package_version:null})).toContain("计划已变化；请重新预检并确认");
});
