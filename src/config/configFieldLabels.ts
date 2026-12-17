/** 弹层定位：Bot 对话策略表单分组。 */

/** 后端未返回 label 时的字段标题兜底（与 Pallas-Bot field_labels.py 对齐）。 */
export const FALLBACK_FIELD_LABELS: Record<string, string> = {
  llm_chat_enabled: "启用智能对话",
  chat_enable: "启用酒后 RWKV（独立通道）",
  llm_session_enabled: "记住多轮上下文",
  llm_session_user_window: "用户上下文条数",
  llm_session_group_window: "参考的群聊消息条数",
  llm_session_group_ambient_enabled: "参考最近的群聊消息",
  llm_session_user_ttl_sec: "用户会话过期（秒）",
  llm_session_private_ttl_sec: "私聊会话过期（秒）",
  llm_session_max_content_len: "单条会话字数上限",
  llm_session_strip_vision_enabled: "写入会话时去掉图片",
  llm_session_summary_enabled: "会话过长时生成摘要",
  llm_session_summary_threshold: "触发摘要的消息条数",
  llm_session_summary_keep_messages: "摘要后保留近期条数",
  llm_speak_perception_enabled: "启用发言感知",
  llm_speak_mention_enabled: "别名提及时进对话",
  llm_speak_ambient_enabled: "允许主动接话",
  llm_speak_ambient_rate: "主动接话概率",
  llm_speak_ambient_min_score: "主动接话最低分",
  llm_speak_ambient_cooldown_sec: "主动接话间隔（秒）",
  llm_speak_min_alias_len: "别名最短匹配长度",
  llm_speak_followup_enabled: "被点名后允许继续对话",
  llm_speak_followup_window_sec: "不用再次点名的时长（秒）",
  llm_speak_followup_max_total_sec: "续聊最长总时长（秒）",
  llm_chat_char_budget: "LLM 对话上下文字符预算",
  llm_chat_daily_calls_limit: "智能对话每日调用上限（次数）",
  llm_chat_daily_tokens_limit: "智能对话每日总 Token 上限（token）",
  llm_semantic_style_realtime_daily_limit: "语义风格标注每日预算（次数）",
  llm_memory_graph_extract_daily_budget: "图谱抽取每日上限（次数）",
  llm_relationship_affinity_llm_daily_limit: "好感度大模型判定每日上限（次数）",
  llm_tools_enabled: "允许调用工具",
  llm_agent_followup_daily_limit: "每群每日主动跟进上限（次）",
  llm_tools_selective: "按意图筛选工具",
  llm_tools_soft_recall_enabled: "按消息内容找相关工具",
  llm_tools_soft_recall_min_score: "工具最低匹配分",
  llm_tools_soft_recall_max_candidates: "最多推荐几个相关工具",
  llm_tools_max_rounds: "工具调用最多轮数",
  llm_tools_blacklist: "工具黑名单",
  llm_tools_desc_max_len: "工具描述最大长度",
  mcp_servers: "MCP 服务器",
  llm_mcp_http_allowlist: "MCP HTTP 允许前缀",
  keenable_api_key: "Keenable 搜索密钥（可选）",
  deepseek_search_api_key: "DeepSeek Search API 密钥（可选）",
  web_search_api_url: "搜索接口完整地址",
  tavily_api_key: "搜索接口密钥",
  llm_governance_enabled: "对话限流与保护",
  conversation_feature_level: "对话能力档位",
  llm_memory_rag_enabled: "群记忆检索",
  llm_vector_retrieve: "记忆/知识检索模式",
  llm_embedding_model: "Embedding 模型",
  llm_embedding_provider: "向量提供方",
  llm_embedding_provider_id: "Embedding 线路",
  llm_embedding_base_url: "Embedding 接口地址",
  llm_embedding_api_key: "Embedding API Key",
  llm_embedding_api_backends: "Embedding 备线",
  llm_memory_rag_top_k: "记忆检索条数",
  llm_memory_max_per_group: "每群记忆上限",
  llm_memory_content_max_len: "单条记忆字数上限",
  llm_memory_auto_episode_enabled: "自动沉淀会话为记忆",
  llm_memory_auto_episode_cooldown_sec: "自动摘要/沉淀冷却（秒）",
  llm_memory_auto_episode_daily_budget: "自动摘要每日预算（次数）",
  llm_memory_auto_ip_enabled: "自动提炼 IP 知识",
  llm_memory_auto_ip_daily_budget: "IP 知识每日预算（次数）",
  llm_memory_auto_ip_cooldown_sec: "IP 知识提炼冷却（秒）",
  llm_memory_graph_extract_enabled: "记忆图谱抽取",
  llm_memory_graph_extract_on_write: "写入后自动抽取图谱",
  llm_memory_hiergraph_max_layers: "分层图谱最大层数",
  llm_relationship_notes_enabled: "关系备注",
  llm_output_filter_enabled: "回复输出过滤",
  llm_output_filter_chat_hard_phrases: "LLM 对话硬拦截词",
  llm_output_filter_chat_soft_phrases: "LLM 对话软拦截词",
  llm_chat_max_concurrency: "LLM 对话并发上限",
  llm_reply_gate_enabled: "跳过不需要回复的消息",
  llm_current_turn_decision_enabled: "启用本轮动作决策",
  llm_chat_queue_merge: "冷却期合并多条 @",
  llm_reply_postprocess_enabled: "回复后处理",
  llm_reply_typo_enabled: "偶发近音错别字",
  llm_reply_typo_rate: "单字错别字概率",
  llm_sticker_fit_enabled: "表情适配与反馈",
  llm_reply_effect_eval_enabled: "记录回复效果评分",
  llm_persona_output_firewall: "人设输出防火墙",
};

/** 旧版 Bot 随 schema 下发的标题；仅匹配键与旧标题均相同的项。 */
export const LEGACY_FIELD_LABELS: Readonly<Partial<Record<string, string>>> = {
  llm_session_group_ambient_enabled: "注入群旁听上下文",
  llm_session_group_window: "群旁听上下文条数",
  llm_speak_ambient_enabled: "氛围插嘴",
  llm_speak_ambient_rate: "氛围插嘴概率",
  llm_speak_ambient_min_score: "氛围插嘴最低分",
  llm_speak_ambient_cooldown_sec: "氛围插嘴冷却（秒）",
  llm_speak_followup_enabled: "硬触发后续聊软窗",
  llm_speak_followup_window_sec: "续聊软窗时长（秒）",
  llm_tools_soft_recall_enabled: "软召回工具候选",
  llm_tools_soft_recall_min_score: "软召回最低匹配分",
  llm_tools_soft_recall_max_candidates: "软召回最多候选数",
};

export type LlmBotFieldGroupTier = "essential" | "advanced";

export type LlmStrategyArea = "service" | "timing" | "reply" | "queue" | "advanced";

export interface LlmBotFieldGroupDef {
  area: LlmStrategyArea;
  title: string;
  keys: readonly string[];
  tier: LlmBotFieldGroupTier;
  hint?: string;
  anchorId?: string;
}

/** 策略表单：会话/记忆细项已拆到对话子面板，此处只留总开关级入口。 */
export const LLM_BOT_FIELD_GROUPS: ReadonlyArray<LlmBotFieldGroupDef> = [
  {
    title: "对话服务",
    area: "service",
    tier: "essential",
    keys: [
      "llm_chat_enabled",
      "llm_tools_enabled",
    ],
    hint: "智能对话负责生成回复；仅在需要时开放工具调用。",
  },
  {
    title: "发言触发",
    area: "timing",
    tier: "essential",
    anchorId: "llm-speak-perception",
    keys: [
      "llm_speak_perception_enabled",
      "llm_speak_mention_enabled",
      "llm_speak_ambient_enabled",
      "llm_speak_followup_enabled",
      "llm_reply_gate_enabled",
    ],
    hint: "决定被 @、被喊名字、群聊接话或续聊时，哪些消息可以触发智能对话。",
  },
  {
    title: "工具与兼容设置",
    area: "advanced",
    tier: "advanced",
    keys: [
      "chat_enable", "chat_tts_enable", "drunk_tts_min_chars", "drunk_tts_min_drunkenness",
      "conversation_feature_level",
      "llm_current_turn_decision_enabled", "llm_tools_selective", "llm_tools_soft_recall_enabled",
      "llm_tools_soft_recall_min_score", "llm_tools_soft_recall_max_candidates", "llm_tools_max_rounds",
      "llm_tools_blacklist", "llm_tools_desc_max_len", "llm_tools_history_daily_budget",
    ],
    hint: "默认无需调整；用于兼容旧通道、工具筛选与维护者策略调优。",
  },
  {
    title: "主动发言与续聊",
    area: "timing",
    tier: "advanced",
    anchorId: "llm-speak-perception-tuning",
    keys: [
      "llm_speak_ambient_rate",
      "llm_speak_ambient_min_score",
      "llm_speak_ambient_cooldown_sec",
      "llm_speak_ambient_budget_limit",
      "llm_speak_ambient_budget_window_sec",
      "llm_speak_min_alias_len",
      "llm_speak_followup_window_sec",
      "llm_speak_followup_max_total_sec",
    ],
    hint: "主动接话可以限制频率；点名后可以设置多长时间内不用再 @。",
  },
  {
    title: "闭嘴静默",
    area: "timing",
    tier: "advanced",
    keys: [
      "llm_shut_up_silence_enabled",
      "llm_shut_up_silence_min_sec",
      "llm_shut_up_silence_max_sec",
    ],
    hint: "群里让牛牛「闭嘴」时随机静默一段时间；说「说话 / 回话」可提前解除，静默期内仍执行命令。",
  },
  {
    title: "输出过滤",
    area: "reply",
    tier: "advanced",
    keys: [
      "llm_output_filter_enabled",
      "llm_output_filter_chat_hard_phrases",
      "llm_output_filter_chat_soft_phrases",
      "llm_persona_output_firewall",
    ],
    hint: "发送前检查客服套话、不合适的邀约等。人设检查是另一道规则，用来拦截自称模型、泄露提示词等回复。",
  },
  {
    title: "对话排队",
    area: "queue",
    tier: "advanced",
    keys: [
      "llm_chat_queue_enabled",
      "llm_chat_queue_max",
      "llm_chat_queue_wait_sec",
      "llm_chat_queue_merge",
    ],
    hint: "同时处理不过来时，决定 @ 消息要不要排队、等多久，以及是否合并同一个人的连发消息。",
  },
  {
    title: "并发与保护",
    area: "queue",
    tier: "advanced",
    keys: ["llm_chat_max_concurrency", "llm_governance_enabled"],
    hint: "限制同一时间能处理的智能对话数量，并启用排队、冷却与背压保护；不控制单次回复字数。",
  },
  {
    title: "表情图",
    area: "reply",
    tier: "advanced",
    anchorId: "llm-sticker",
    keys: [
      "llm_chat_sticker_enabled",
      "llm_chat_sticker_cooldown_sec",
      "llm_sticker_vision_enabled",
      "llm_sticker_vision_candidate_count",
      "llm_sticker_vision_timeout_sec",
      "llm_sticker_vision_max_per_hour",
      "llm_chat_sticker_max_per_hour",
      "llm_sticker_label_backfill_enabled",
      "llm_sticker_label_timeout_sec",
    ],
    hint: "Bot 文本按需附带 Repeater 表情图；视觉模型可进一步从语义候选中挑更贴的图，候选越多越准但更耗视觉模型额度。该视觉模型也复用于「聊天看图」——主对话模型不支持图片时用它把图转成文字描述。",
  },
  {
    title: "回复格式",
    area: "reply",
    tier: "advanced",
    keys: [
      "llm_reply_postprocess_enabled",
      "llm_reply_typo_enabled",
      "llm_reply_typo_rate",
      "llm_reply_trim_terminal_period_enabled",
      "llm_reply_trim_terminal_period_rate",
      "llm_sticker_fit_enabled",
    ],
    hint: "调整发出的文字和表情：错别字、省略句号与表情反馈。各选项的生效条件见说明。",
  },
  {
    title: "气泡与提及",
    area: "reply",
    tier: "advanced",
    keys: [
      "llm_bubble_delay_base_sec",
      "llm_bubble_delay_per_char",
      "llm_bubble_delay_jitter",
      "llm_reply_mention_cooldown_sec",
    ],
    hint: "多气泡之间的停顿节奏，以及模型在回复里主动 @ 群成员的最短间隔。",
  },
  {
    title: "表情包习惯",
    area: "reply",
    tier: "advanced",
    keys: [
      "llm_sticker_habit_enabled",
      "llm_sticker_habit_min_count",
      "llm_sticker_habit_top_k",
      "llm_sticker_habit_backfill_days",
    ],
    hint: "统计群友常用表情包并写进人物事实；只统计图片消息，商城表情暂不计入。",
  },
  {
    title: "表情库",
    area: "reply",
    tier: "advanced",
    keys: [
      "llm_sticker_library_enabled",
      "llm_sticker_library_auto_collect",
      "llm_sticker_library_max_items",
    ],
    hint: "独立持久表情库：标签识别为表情包时自动收集；满额优先淘汰最少使用的自动条目。",
  },
  {
    title: "调试与运行维护",
    area: "advanced",
    tier: "advanced",
    keys: [
      "llm_runtime_snapshot_enabled",
      "llm_reply_effect_eval_enabled",
      "llm_chat_turn_timeout_sec",
      "llm_chat_turn_max_http_attempts",
    ],
    hint: "保存请求快照（含提示词与正文，最多 7 天，默认关）、记录回复效果评分，以及单轮模型请求的超时与重试次数；日常无需调整。",
  },
];

export const LLM_SESSION_DETAIL_KEYS = [
  "llm_session_user_window",
  "llm_session_group_window",
  "llm_session_group_ambient_enabled",
  "llm_session_user_ttl_sec",
  "llm_session_private_ttl_sec",
  "llm_session_max_content_len",
  "llm_session_strip_vision_enabled",
  "llm_session_user_storage_window",
  "llm_session_summary_enabled",
  "llm_session_summary_threshold",
  "llm_session_summary_keep_messages",
  "llm_session_summary_cooldown_sec",
  "llm_session_summary_daily_budget",
] as const;

export const LLM_MEMORY_DETAIL_KEYS = [
  "llm_vector_retrieve",
  "llm_embedding_provider",
  "llm_embedding_provider_id",
  "llm_embedding_model",
  "llm_embedding_base_url",
  "llm_embedding_api_key",
  "llm_embedding_api_backends",
  "llm_memory_rag_top_k",
  "llm_memory_max_per_group",
  "llm_memory_content_max_len",
  "llm_memory_auto_episode_enabled",
  "llm_memory_auto_episode_summary_enabled",
  "llm_memory_auto_episode_cooldown_sec",
  "llm_memory_auto_episode_daily_budget",
  "llm_memory_auto_ip_enabled",
  "llm_memory_auto_ip_cooldown_sec",
  "llm_memory_auto_ip_daily_budget",
  "llm_memory_auto_person_facts_enabled",
  "llm_memory_auto_person_facts_cooldown_sec",
  "llm_memory_auto_person_facts_daily_budget",
  "llm_memory_graph_extract_enabled",
  "llm_memory_graph_extract_on_write",
  "llm_memory_graph_extract_on_write_group_ids",
  "llm_memory_graph_extract_daily_budget",
  "llm_memory_graph_retrieve_enabled",
  "llm_memory_hiergraph_max_layers",
  "llm_memory_decay_half_life_days",
  "llm_memory_decay_min_importance",
  "llm_memory_hit_boost_enabled",
  "llm_memory_hit_boost_sec",
  "llm_relationship_notes_enabled",
  "llm_relationship_affinity_enabled",
  "llm_relationship_affinity_ambient_enabled",
  "llm_relationship_affinity_delta_max",
  "llm_relationship_affinity_llm_cooldown_s",
  "llm_relationship_affinity_daily_decay_step",
  "llm_relationship_affinity_silence_threshold",
  "llm_relationship_affinity_silence_max_penalty",
] as const;

/** AI 配置「预算」分段：各任务每日调用/输入上限与上下文预算。 */
export const LLM_DAILY_BUDGET_DETAIL_KEYS = [
  "llm_agent_followup_daily_limit",
  "llm_chat_daily_calls_limit",
  "llm_chat_daily_tokens_limit",
  "llm_chat_char_budget",
  "llm_semantic_style_realtime_daily_limit",
  "llm_relationship_affinity_llm_daily_limit",
  "llm_sticker_label_realtime_daily_limit",
  "llm_sticker_label_backfill_daily_limit",
] as const;

export const LLM_WEB_SEARCH_KEYS = [
  "keenable_api_key",
  "deepseek_search_api_key",
  "web_search_api_url",
  "tavily_api_key",
] as const;

/** 其他编辑表面的字段（策略表单不重复展示）。 */
export const LLM_MEDIA_KEYS = ["ai_server_host", "ai_server_port"] as const;
export const LLM_TOOLS_PANEL_KEYS = ["mcp_servers", "llm_mcp_http_allowlist"] as const;
export const LLM_SESSION_PANEL_KEYS = ["llm_session_enabled", ...LLM_SESSION_DETAIL_KEYS] as const;
export const LLM_MEMORY_PANEL_KEYS = ["llm_memory_rag_enabled", ...LLM_MEMORY_DETAIL_KEYS] as const;

export const HIDDEN_LLM_STRATEGY_FIELDS = new Set<string>([
  ...LLM_SESSION_PANEL_KEYS,
  ...LLM_MEMORY_PANEL_KEYS,
  ...LLM_DAILY_BUDGET_DETAIL_KEYS,
  ...LLM_WEB_SEARCH_KEYS,
  ...LLM_MEDIA_KEYS,
  ...LLM_TOOLS_PANEL_KEYS,
]);

export function llmBotFieldGroupsForMode(isSimpleMode: boolean): ReadonlyArray<LlmBotFieldGroupDef> {
  if (!isSimpleMode) return LLM_BOT_FIELD_GROUPS;
  return LLM_BOT_FIELD_GROUPS.filter((group) => group.tier === "essential");
}
