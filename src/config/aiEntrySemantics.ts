import { AI_OBSERVATION_DEFAULT_PATH } from "@/config/aiObservationSections";

/** 配置 / 治理 / 观测入口的统一说明与跳转目标 */
export const AI_ENTRY_RUNTIME = {
  label: "AI 观测",
  shortLead: "查看用量、会话与运行日志。媒体服务的启动和停止在「媒体配置」。",
  path: AI_OBSERVATION_DEFAULT_PATH,
} as const;

export const AI_ENTRY_GOVERNANCE = {
  label: "回复诊断",
  shortLead: "查看指定 Bot 和群聊的回复流水线与提示词。",
  path: "/ai/diagnostics",
} as const;

export const AI_ENTRY_SITE_GATEWAY_CHECK = {
  label: "站点级网关检测",
  shortLead: "按画画等服务网关地址，批量探测画画、点歌、MAA 等连通性。",
  path: "/media?panel=draw",
} as const;

export const AI_ENTRY_PLUGIN_CONFIG_CHECK = {
  label: "插件配置检测",
  shortLead: "按本页草稿，只探测与该插件相关的网关或参数。",
} as const;

export const AI_ENTRY_CONNECTION_DIAG = {
  label: "连接诊断",
  shortLead: "使用当前地址和访问令牌测试媒体服务连接（Pallas-Bot-AI）。",
  path: "/media?panel=service",
} as const;

/** task 相关配置分层说明（Provider / 路由页共用，避免同名 task 被当成同一项） */
export const AI_TASK_CONFIG_HINTS = {
  providerSection: "先添加提供方和模型，再到「任务编排」选择每类任务使用的模型。",
  providerIntro: "通常保存后无需重启 Bot。建议用环境变量保存 API 密钥，不要在截图或日志里分享密钥。",
  providerTaskRoute: "「自动」=按备用链路依次试；选中某一提供方=这类任务固定走它。",
  providerTaskModel: "给该提供方的某类任务指定模型名；留空则用提供方默认模型。",
  routingSection: "这里只设置本机 Ollama 的分档。云端模型和单项任务的模型在「任务编排」设置。",
  routingIntro: "单模型模式沿用「运行模型」。启用多模型后，可以为不同负载的任务分配本机模型。",
  routingTaskModels: "按任务选模型已并到「任务编排」；这里旧项仅作兼容回退。",
  routingProviderTaskReadonly: "只读摘要，改法：回到「提供方 / 任务编排」页。",
} as const;
