import { isAxiosError } from "axios";
import { http } from "./http";

import type { components } from "./generated/pallasConsoleOpenapi";

export type McpProbeResult = components["schemas"]["McpProbeResultData"];

const errors: Record<string, string> = {
  server_not_found: "服务器未保存或已移除",
  duplicate_server_id: "服务器 ID 重复",
  configuration_changed: "配置已变更，请刷新后重试",
  invalid_url: "服务地址无效",
  url_not_allowed: "服务地址不在允许列表",
  probe_busy: "已有连接测试在运行，请稍后再试",
  stdio_confirmation_required: "需要确认启动已保存的本地命令",
  stdio_unsupported_platform: "当前系统不支持安全的独立本地进程测试",
  missing_command: "缺少启动命令",
  unsupported_transport: "连接方式暂不支持",
  redirect_rejected: "拒绝服务重定向",
  http_error: "服务返回 HTTP 错误",
  unsupported_encoding: "服务响应编码不支持",
  protocol_error: "MCP 协议响应无效",
  invalid_cursor: "工具发现分页无效",
  response_too_large: "服务响应超出安全限制",
  timeout: "连接测试超时",
  connection_failed: "无法连接服务器",
};

export function mcpProbeErrorMessage(code: string): string {
  return errors[code] ?? "连接测试未完成，请检查服务配置";
}

export function mcpProbeRequestError(error: unknown): string {
  if (isAxiosError(error)) {
    if (error.response?.status === 404 || error.response?.status === 405) return "当前 Bot 未支持独立连接测试，请更新 Bot";
    if (error.response?.status === 401 || error.response?.status === 403) return "无法验证控制台权限";
    if (error.code === "ECONNABORTED") return "连接测试超时";
  }
  return "连接测试请求失败，请稍后重试";
}

/** Only an existing saved server ID is sent. Never transmit command, URL or credentials. */
export async function probeMcpServer(serverId: string, confirmStdio: boolean, signal?: AbortSignal): Promise<McpProbeResult> {
  const { data: body } = await http.post<{ ok?: boolean; data?: McpProbeResult }>("/llm/tools/mcp/probe", {
    server_id: serverId,
    confirm_stdio: confirmStdio,
  }, { timeout: 30000, signal });
  const result = body?.data;
  if (!body?.ok || !result || result.server_id !== serverId || typeof result.ok !== "boolean" ||
    typeof result.transport !== "string" || !Array.isArray(result.tools) ||
    typeof result.error_code !== "string" || typeof result.truncated !== "boolean" ||
    !Number.isInteger(result.elapsed_ms) || result.elapsed_ms < 0 || (result.server_enabled !== null && typeof result.server_enabled !== "boolean") || result.tools.length > 100 ||
    new Set(result.tools.map(tool => tool?.name)).size !== result.tools.length ||
    !result.tools.every(tool => tool && typeof tool.name === "string" && /^[A-Za-z0-9_.:-]{1,128}$/.test(tool.name) &&
      typeof tool.enabled === "boolean" && typeof tool.read_only_hint === "boolean")) {
    throw new Error("invalid_mcp_probe_result");
  }
  return result;
}
