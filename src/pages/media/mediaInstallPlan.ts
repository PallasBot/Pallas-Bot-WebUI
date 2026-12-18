import { isAxiosError } from "axios";
import type { AiInstallPlan, AiInstallRequest } from "@/api/console";

const CAPABILITIES: Record<string, string> = { sing: "唱歌", tts: "牛牛说", request: "点歌", play: "播放" };
const REPAIRS: Record<string, string> = {
  configure_runtime: "检查本机运行设置", configure_device: "更换设备或检查驱动与运行时",
  release_port: "在部署端核对端口占用者，不自动停止其他进程", free_disk: "在目标磁盘释放空间后重试",
  connect_existing: "前往连接设置，使用已有服务", select_models: "核对所选能力的模型与音色",
  configure_source: "检查服务端配置的下载源及网络", configure_permissions: "检查目标目录的写入权限",
};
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
    ...(plan.target_version ? [`目标版本：${plan.target_version}`] : []),

  ];
}
export function planBlockers(plan: AiInstallPlan): string[] {
  return [...new Set([
    ...plan.blocked_reasons,
    ...(plan.preflight ?? []).filter(check => check.required && ["failed", "missing"].includes(check.status)).map(check => `${check.label}：${check.reason}${check.action && REPAIRS[check.action] ? `；${REPAIRS[check.action]}` : ""}`),
  ])];
}
export function installConflict(error: unknown): { code: string; message: string; job_id?: string; blocked_reasons?: string[] } | null {
  if (!isAxiosError(error) || error.response?.status !== 409) return null;
  const detail = error.response.data?.detail;
  if (!detail || typeof detail !== "object" || typeof detail.code !== "string") return null;
  return detail;
}
