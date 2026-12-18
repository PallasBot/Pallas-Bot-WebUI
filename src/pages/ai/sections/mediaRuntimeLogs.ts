import { isAxiosError } from "axios";
import type { AiExtensionLogsData } from "@/api/console";
import type { AiExtensionLogKind } from "@/config/aiConstants";

export type MediaLogSeverity = "warning" | "error" | "other";
export type MediaLogRecord = { text: string; severity: MediaLogSeverity };
const LEVEL = "(TRACE|DEBUG|INFO|SUCCESS|WARN(?:ING)?|ERROR|CRITICAL|FATAL)";
const TIME = "(?:(?:\\d{4}-)?\\d{2}-\\d{2}[ T])?\\d{2}:\\d{2}:\\d{2}(?:[.,]\\d+)?(?:Z|[+-]\\d{2}:?\\d{2})?";
const LOG_HEADERS = [
  // AI Loguru: MM-DD HH:mm:ss [LEVEL   ] {module} or legacy ISO timestamp | LEVEL |
  new RegExp(`^${TIME}\\s+(?:\\[\\s*${LEVEL}\\s*\\]|\\|\\s*${LEVEL}\\s*\\|)`, "i"),
  // Celery: [YYYY-MM-DD HH:mm:ss,mmm: WARNING/ForkPoolWorker-1] ...
  new RegExp(`^\\[${TIME}:\\s*${LEVEL}(?:/[^\\]]+)?\\]`, "i"),
  // Uvicorn's native formatter: ERROR:    ...
  new RegExp(`^${LEVEL}:\\s`, "i"),
  new RegExp(`^\\[\\s*${LEVEL}\\s*\\](?:\\s|$)`, "i"),
];

function severityForLevel(level: unknown): MediaLogSeverity {
  if (typeof level !== "string") return "other";
  const value = level.trim().toUpperCase();
  if (value === "ERROR" || value === "CRITICAL" || value === "FATAL") return "error";
  if (value === "WARN" || value === "WARNING") return "warning";
  return "other";
}

/** Match only known level slots in log headers, never free-form body vocabulary. */
export function mediaLogRecord(text: string, structuredLevel?: unknown): MediaLogRecord {
  if (structuredLevel != null) return { text, severity: severityForLevel(structuredLevel) };
  const plain = text.replace(/\u001b\[[0-9;]*m/g, "");
  for (const re of LOG_HEADERS) {
    const m = re.exec(plain);
    if (m) return { text, severity: severityForLevel(m.slice(1).find(Boolean)) };
  }
  return { text, severity: "other" };
}

export function historyLogRecord(line: unknown): MediaLogRecord | null {
  if (typeof line === "string") return mediaLogRecord(line);
  if (line && typeof line === "object") {
    const value = line as Record<string, unknown>;
    const text = value.line ?? value.message ?? value.text;
    if (typeof text === "string") return mediaLogRecord(text, value.level);
  }
  return null;
}

export type MediaLogIssue = { text: string; retryable: boolean; showMount?: boolean };
const ISSUES: Record<string, MediaLogIssue> = {
  auth_failed: { text: "媒体服务鉴权失败，请核对连接密钥", retryable: false },
  unsupported_source: { text: "当前 AI 版本不支持此日志来源，请升级 AI 或配置对应日志挂载", retryable: false, showMount: true },
  unsupported_bot: { text: "当前 Bot 版本不支持此日志来源，请更新 Bot 后重试", retryable: false },
  console_auth: { text: "控制台会话失效，请重新登录", retryable: false },
  remote_unavailable: { text: "远端日志连接中断，请检查服务连接", retryable: true },
  log_missing: { text: "未找到对应日志文件，请检查服务与日志配置", retryable: false, showMount: true },
  path_denied: { text: "日志路径不在允许范围内，已拒绝读取", retryable: false },
  log_unreadable: { text: "日志文件无法读取，请检查权限", retryable: false },
  connection: { text: "日志的实时连接已中断，正在尝试重连", retryable: true },
};

export function mediaLogIssue(payload: { code?: unknown; retryable?: unknown; error?: unknown }, fallback = "无法读取日志，请检查服务连接"): MediaLogIssue {
  const code = typeof payload.code === "string" ? payload.code : "";
  const detail = typeof payload.error === "string" ? payload.error : "";
  const known = (Object.hasOwn(ISSUES, code) ? ISSUES[code] : undefined)
    // Legacy Bot messages are only used to recognize fixed categories, never rendered directly.
    || (/鉴权|未授权|401/.test(detail) ? ISSUES.auth_failed
      : /不支持|422/.test(detail) ? ISSUES.unsupported_source
      : /越界|拒绝/.test(detail) ? ISSUES.path_denied
      : /不存在|未找到|未挂载/.test(detail) ? ISSUES.log_missing
      : /权限|不可读/.test(detail) ? ISSUES.log_unreadable
      : /远端|连接|网络/.test(detail) ? ISSUES.remote_unavailable : undefined);
  return known
    ? { ...known, retryable: known.retryable && payload.retryable !== false }
    : { text: fallback, retryable: payload.retryable === true };
}

export function mediaLogHttpIssue(error: unknown, kind: AiExtensionLogKind): MediaLogIssue {
  if (error instanceof MediaLogReadError) return error.issue;
  if (isAxiosError(error)) {
    const status = error.response?.status;
    if (status === 401 || status === 403) return ISSUES.console_auth;
    if (status === 404 || status === 405 || (status === 422 && kind === "celery-fast")) {
      return { ...ISSUES.unsupported_bot, text: kind === "celery-fast"
        ? "当前 Bot 版本不支持快速队列日志，请更新 Bot；其他来源仍可使用"
        : "当前 Bot 版本不支持运行日志接口，请更新 Bot" };
    }
    if (!status || status >= 500) return ISSUES.remote_unavailable;
  }
  return { text: "加载日志失败，请检查连接后刷新", retryable: false };
}

export class MediaLogReadError extends Error {
  constructor(readonly issue: MediaLogIssue) {
    super(issue.text);
  }
}

export function checkLogHistory(data: AiExtensionLogsData): AiExtensionLogsData {
  if (data.error) throw new MediaLogReadError(mediaLogIssue(data));
  return data;
}
