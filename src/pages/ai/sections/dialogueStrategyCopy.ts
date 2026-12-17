/** 接话策略页用语；不覆盖后端的默认值、取值范围和配置键。 */
export const DIALOGUE_STRATEGY_COPY: Partial<Record<string, { label: string; description: string }>> = {
  llm_chat_enabled: {
    label: "启用智能对话",
    description: "允许牛牛用模型生成对话回复。关闭只停用智能对话，不会关闭其他插件或命令。",
  },
  llm_tools_enabled: {
    label: "允许对话调用工具",
    description: "允许智能对话按需使用已配置的工具，例如联网搜索。具体能用哪些工具，仍由场景和权限决定。",
  },
  llm_speak_perception_enabled: {
    label: "允许不 @ 也触发对话",
    description: "开启后，喊别名、主动接话和点名后继续聊可以按各自规则触发。关闭不影响明确 @ 牛牛。",
  },
  llm_speak_mention_enabled: {
    label: "喊牛牛的名字就能接话",
    description: "消息提到牛牛的名字或已识别的别名时，可不 @ 就触发智能对话。触发不代表一定回复。",
  },
  llm_speak_ambient_enabled: {
    label: "没人点名时主动接话",
    description: "允许牛牛在没有人 @ 或喊它时参与群聊。是否触发仍受话题评分、概率、最短间隔和次数限制。",
  },
  llm_speak_followup_enabled: {
    label: "点名后可以直接继续聊",
    description: "同一群里，同一个人在 @ 或喊过牛牛后，短时间内可以不再点名继续聊。其他群友不会共享这段时间。",
  },
  llm_reply_gate_enabled: {
    label: "跳过不需要回复的消息",
    description: "在生成前过滤纯表情、无关片段和没说完的话等，减少打扰与模型调用。关闭后仍有其他回复规则。",
  },
  llm_governance_enabled: {
    label: "对话限流与保护",
    description: "启用并发、排队、冷却与背压保护，避免群很热闹时把模型额度刷爆。这里不控制单次回复字数；字数由回复门控和单次输入长度限制管理。",
  },
  llm_speak_ambient_rate: {
    label: "主动接话概率",
    description: "消息通过评分和频次限制后，再按这个概率决定是否触发。填 0.08 表示 8%，不是每 100 条消息一定回复 8 条。",
  },
  llm_speak_ambient_min_score: {
    label: "主动接话所需分数",
    description: "范围是 0～100。值越高，牛牛越挑话题；得分不够就不会进行概率判断。",
  },
  llm_speak_ambient_cooldown_sec: {
    label: "主动接话最短间隔（秒）",
    description: "同一群两次主动接话至少间隔多久。0 表示不限制间隔；不限制点名和继续聊天。",
  },
  llm_speak_ambient_budget_limit: {
    label: "主动接话次数上限",
    description: "同一个 Bot 在同一个群里，每个统计时段最多尝试主动接话几次。0 表示不限制次数。",
  },
  llm_speak_ambient_budget_window_sec: {
    label: "主动接话统计时长（秒）",
    description: "搭配次数上限使用。例如设成 900 秒、上限 2 次，就是任意最近 15 分钟内最多尝试两次。",
  },
  llm_speak_min_alias_len: {
    label: "触发对话的最短别名长度",
    description: "至少几个字符的别名才用于识别点名。单字容易误触，通常保持至少 2 个字符。",
  },
  llm_speak_followup_window_sec: {
    label: "点名后可继续聊多久（秒）",
    description: "按最近一次点名计时。超时要再 @ 或喊名字；续聊总时长也可能先到。0 表示不开启这段时间。",
  },
  llm_speak_followup_max_total_sec: {
    label: "连续免点名的总上限（秒）",
    description: "从这一轮第一次点名起计时，即使中间又点名，也不会延长总上限。0 不代表不限时；不想免点名续聊请直接关开关。",
  },
  llm_chat_max_concurrency: {
    label: "同时处理的对话数",
    description: "限制同一时间能处理几条智能对话。提高上限会让更多请求同时发给模型，不一定让单条回复更快。",
  },
  llm_chat_queue_enabled: {
    label: "忙时让 @ 消息排队",
    description: "并发已满时，明确 @ 牛牛的对话可以排队；满队或超时仍可能不回复。主动接话不走这条队列。",
  },
  llm_chat_queue_max: {
    label: "最多同时排队的对话数",
    description: "队列满时，新请求会挤掉等得最久的一条。排队不保证一定回复。",
  },
  llm_chat_queue_wait_sec: {
    label: "排队最长等待时间（秒）",
    description: "等待空位的时间上限。到点还没轮到就放弃；不包含轮到之后的模型生成时间。",
  },
  llm_chat_queue_merge: {
    label: "合并连发的 @ 消息",
    description: "同一个人在短时间里连发多条符合条件的消息时，尽量合在一起处理，减少重复回复。",
  },
  llm_output_filter_enabled: {
    label: "过滤不合适的回复",
    description: "发送前检查下面列出的词句。触发时，牛牛可能改用原有接话语料，也可能不发送本条回复。",
  },
  llm_output_filter_chat_hard_phrases: {
    label: "直接拦截的词句",
    description: "逐条添加要拦截的文字，例如不想让牛牛说的客服套话。需要开启「过滤不合适的回复」。",
  },
  llm_output_filter_chat_soft_phrases: {
    label: "需要关注的拦截词句",
    description: "也会参与回复过滤，处理可能与直接拦截相似，不是只记录或预警。",
  },
  llm_persona_output_firewall: {
    label: "检查回复是否符合人设",
    description: "检查泄露提示词、自称模型等不符合设定的输出。是否重试、如何回退，按下方选项处理。",
  },
  llm_reply_postprocess_enabled: {
    label: "发送前调整回复样式",
    description: "允许应用偶发错别字、省略句号等格式设置。只改变最终发出的样式，不把这类改动写回学习样本。",
  },
  llm_reply_typo_enabled: {
    label: "偶尔使用同音错别字",
    description: "开启后，短文字可能带有偶发近音错字。还需开启「发送前调整回复样式」。",
  },
  llm_reply_typo_rate: {
    label: "每个字出现错别字的概率",
    description: "填 0.01 表示约 1%。只有同时开启样式调整和错别字选项时才生效。",
  },
  llm_chat_sticker_enabled: {
    label: "文字回复后可附表情图",
    description: "群聊文字回复发出后，有合适的候选表情时可以跟发一张图；没有候选就只发文字。",
  },
  llm_sticker_vision_enabled: {
    label: "用视觉模型挑选表情图",
    description: "有足够候选时可以调用视觉模型选图，会额外消耗模型额度。相关模型在「任务编排」里配置。",
  },
  llm_current_turn_decision_enabled: {
    label: "回复前让模型判断怎么接话",
    description: "生成回复前，额外调用一次模型判断要不要回复、怎么接话、是否用工具。会增加用时和费用，可在「任务编排」选用不同模型。",
  },
};
