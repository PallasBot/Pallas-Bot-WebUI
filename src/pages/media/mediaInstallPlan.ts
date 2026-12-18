import { isAxiosError } from "axios";
import type { AiInstallPlan, AiInstallRequest } from "@/api/console";

export const MEDIA_REDIS_HREF = "/media?panel=service#media-redis";
export function planHasRedisBlocker(plan: AiInstallPlan): boolean { return (plan.preflight ?? []).some(check => check.id === "redis" && check.required && check.status !== "ok"); }

const CAPABILITIES: Record<string, string> = { sing: "唱歌", tts: "牛牛说", request: "点歌", play: "播放" };
const REPAIRS: Record<string, string> = {
  configure_runtime: "检查本机运行设置", configure_device: "更换设备或检查驱动与运行时",
  release_port: "在部署端核对端口占用者，不自动停止其他进程", free_disk: "在目标磁盘释放空间后重试",
  connect_existing: "前往连接设置，使用已有服务", select_models: "核对所选能力的模型与音色",
  configure_source: "检查服务端配置的下载源及网络", configure_permissions: "检查目标目录的写入权限",
};
const REDIS_SOURCES: Record<string, string> = {
  external: "外部 Redis",
  will_create: "将创建专用 Redis",
  managed: "已托管 Redis",
  needs_recheck: "Redis 需要复检",
  external_required: "需要外部 Redis",
};
const REDIS_REASONS: Record<string, string> = {
  redis_external_configured: "复用已配置连接",
  redis_connection_failed: "连接验证失败；检查外部服务",
  redis_configuration_conflict: "继承环境和 AI 配置冲突；请先统一连接",
  redis_managed_create: "确认后创建本机专用实例",
  redis_managed_verified: "已验证专用实例归属",
  redis_managed_recheck: "复检实例归属和连接",
  redis_managed_restart: "需要恢复启动既有专用实例",
  redis_plan_stale: "计划已变化；请重新预检并确认",
  redis_external_required: "当前环境仅支持外部服务",
  redis_package_unavailable: "当前平台无可信软件包；配置外部 Redis",
  redis_not_confirmed: "请重新预检并确认",
  redis_config_invalid: "连接配置无效；检查 AI 连接设置",
};
/** Only render controlled labels and a validated public package version, never echo server strings. */
export function redisSummary(value: unknown): string | undefined {
  if (value == null) return undefined;
  if (typeof value !== "object" || Array.isArray(value)) return "Redis 需要复检";
  const redis = value as Record<string, unknown>;
  const source = typeof redis.source === "string" && Object.hasOwn(REDIS_SOURCES, redis.source) ? redis.source : "needs_recheck";
  const reason = typeof redis.reason_code === "string" && Object.hasOwn(REDIS_REASONS, redis.reason_code) ? REDIS_REASONS[redis.reason_code] : undefined;
  const version = ["managed", "will_create"].includes(source) && typeof redis.package_version === "string" && /^v?\d{1,4}\.\d{1,4}\.\d{1,4}(-\d{1,4}\+deb\d{1,4}u\d{1,4})?$/.test(redis.package_version) ? redis.package_version : undefined;
  return [REDIS_SOURCES[source], version && `版本 ${version}`, reason].filter(Boolean).join("；");
}
export function installBytes(bytes?: number | null): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return "未知";
  const units = ["B", "KiB", "MiB", "GiB", "TiB"];
  const index = bytes > 0 ? Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024))) : 0;
  return `${Number((bytes / 1024 ** Math.max(0, index)).toFixed(1))} ${units[Math.max(0, index)]}`;
}
export function planSummary(plan: AiInstallPlan, request: AiInstallRequest): string[] {
  const selected = plan.selected_capabilities ?? request.prepare_capabilities ?? [];
  const extension = plan.extension_action ?? (selected.length ? "prepare" : "none");
  return [
    `能力：${selected.length ? selected.map(id => CAPABILITIES[id] || id).join("、") : "仅运行时"}；设备：${(plan.device ?? (request.use_gpu ? "gpu" : "cpu")).toUpperCase()}`,
    `预计下载：${installBytes(plan.download_bytes)}；磁盘峰值：${installBytes(plan.disk_bytes)}`,
    ...((plan.disk_volumes ?? []).map(volume => `${volume.id}：可用 ${installBytes(volume.free_bytes)}／需要 ${installBytes(volume.required_bytes)}`)),
    `扩展：${extension === "prepare" ? "准备所选能力的官方扩展" : "不调整"}；重启：${(plan.restart_scope ?? (plan.starts_runtime ? "runtime" : "none")) === "runtime" ? "仅媒体服务" : "不重启"}，不自动重启 Bot`,
    ...(selected.length ? ["仅在服务支持安全下载时准备缺失资源；否则列出待下载项"] : []),
    ...(plan.redis != null ? [redisSummary(plan.redis)!] : []),
    ...(plan.target_version ? [`目标版本：${plan.target_version}`] : []),

  ];
}
export function planBlockers(plan: AiInstallPlan): string[] {
  return [...new Set([
    ...plan.blocked_reasons,
    ...((plan.blocked_reasons.length || (plan.preflight ?? []).some(check => check.id === "redis" && check.required && ["failed", "missing"].includes(check.status))) && plan.redis != null ? [redisSummary(plan.redis)!] : []),
    ...(plan.preflight ?? []).filter(check => check.required && ["failed", "missing"].includes(check.status)).map(check => `${check.label}：${check.reason}${check.action && REPAIRS[check.action] ? `；${REPAIRS[check.action]}` : ""}`),
  ])];
}
export function installConflict(error: unknown): { code: string; message: string; job_id?: string; blocked_reasons?: string[] } | null {
  if (!isAxiosError(error) || error.response?.status !== 409) return null;
  const detail = error.response.data?.detail;
  if (!detail || typeof detail !== "object" || typeof detail.code !== "string") return null;
  return detail;
}
