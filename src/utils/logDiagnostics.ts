import type { LogEntry } from "@/api/pallasTypes";

const TOPIC_LABELS = {
  webui: "WebUI 更新",
  auto: "自动更新",
  bot: "Bot 更新",
  plugin: "插件配置",
} as const;

export type LogDiagnosticTopic = keyof typeof TOPIC_LABELS;
export type LogDiagnostic = { topic: LogDiagnosticTopic; at: number; label: string; plugin?: string };

const PLUGIN_ID = /^[a-z\d_.-]{1,80}$/i;
const LOG_CLOCK_SLOP_MS = 90_000;
const LOG_LOOKBACK_MS = 5 * 60_000;

function readEpoch(raw: string | null): number | null {
  if (!raw || !/^[1-4]\d{9}$/.test(raw)) return null;
  return Number(raw) * 1000;
}

export function logDiagnosticPath(topic: LogDiagnosticTopic, at: number, plugin?: string): string {
  const params = new URLSearchParams({ diagnostic: topic, at: String(Math.floor(at / 1000)) });
  if (topic === "plugin" && plugin && PLUGIN_ID.test(plugin)) params.set("plugin", plugin);
  return `/logs?${params}`;
}

export function readLogDiagnostic(search: string): LogDiagnostic | null {
  const params = new URLSearchParams(search);
  const topic = params.get("diagnostic");
  const at = readEpoch(params.get("at"));
  if (!topic || !Object.hasOwn(TOPIC_LABELS, topic) || at == null) return null;
  const validTopic = topic as LogDiagnosticTopic;
  const plugin = validTopic === "plugin" ? params.get("plugin") : null;
  return { topic: validTopic, label: TOPIC_LABELS[validTopic], at, ...(plugin && PLUGIN_ID.test(plugin) ? { plugin } : {}) };
}

function absoluteLogTime(time: string): number | null {
  // 旧版服务端日志没有时区，不能用浏览器本地时区把它误判成另一个时段。
  if (!/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:?\d\d)$/i.test(time)) return null;
  const value = Date.parse(time.replace(" ", "T"));
  return Number.isFinite(value) ? value : null;
}

export function matchesLogDiagnostic(entry: LogEntry, diagnostic: LogDiagnostic): boolean {
  const time = absoluteLogTime(entry.time);
  if (time != null && (time < diagnostic.at - LOG_LOOKBACK_MS || time > diagnostic.at + LOG_CLOCK_SLOP_MS)) return false;

  const text = `${entry.scope}\n${entry.message}`;
  const isAuto = /webui_auto_update|\/update\/auto\b|自动更新|automatic update|auto[-_ ]update/i.test(text);
  if (diagnostic.topic === "auto") return isAuto;
  if (diagnostic.topic === "webui" || diagnostic.topic === "bot") {
    if (isAuto) return false;
    const isWebui = /\/update\/apply\b|(?:\[WebUI\]\s*)?\bWebUI[ \t]+(?:更新|update)|更新\s*WebUI/i.test(entry.message);
    const isBot = /\/update\/git\/bot\b|\bBot[ \t]+(?:更新|git|branch|release|update|仓库)|更新\s*Bot/i.test(entry.message);
    if (isWebui || isBot) return diagnostic.topic === "webui" ? isWebui : isBot;
    return /update_api|update_apply_job|\/update\/jobs\b/i.test(text);
  }
  const plugin = diagnostic.plugin?.toLowerCase();
  const pluginMentioned = plugin != null && text.toLowerCase().split(/[^a-z\d_.-]+/).includes(plugin);
  return /(?:plugin_config|plugins\/[^/]+\/config\b|插件配置|保存配置)/i.test(text)
    || (pluginMentioned && (entry.level === "warn" || entry.level === "error"));
}
