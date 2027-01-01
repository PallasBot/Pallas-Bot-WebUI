// Browser smoke test on the built UI, with deterministic fixtures and no live Bot.
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
await stat(path.join(dist, "index.html"));
const origin = "http://pallas-ui.test";
const now = Math.floor(Date.now() / 1000);
const today = new Date().toISOString().slice(0, 10);
const health = { ok: true, nonebot2: "2.5.0", pallas_bot: "v4.7.1-2-ge1144a9", console: { version: "fixture" } };
const bots = [{ connection_key: "mock:bot", self_id: "10001", adapter: "OneBot V11", nickname: "模拟测试账号", online: true }];
const instances = {
  nonebot_bots: bots,
  db_bot_configs: [{ account: 10001, admins: [], disabled_plugins: [], auto_accept_friend: false, auto_accept_group: false, security: true, taken_name: {}, drunk: {}, community_roster_show_qq: true, account_profile_effective: { energy: -0.14, warmth: 0.16, mischief: 0.16, restraint: 0.15, source: "derived" } }],
  pallas_protocol: null,
  protocol_extension: { installed: false, package: "pallas-protocol", uv_extra: null, install_cli: null, activation_policy: null, repository_url: null },
  bot_profiles: { 10001: { nickname: "模拟测试账号" } },
};
const failedDraw = {
  request_id: "fixture-failed-draw", capability: "draw", state: "failed", bot_id: 10001, group_id: 20002,
  user_id: 30003, submitted_at: now - 24, finished_at: now, updated_at: now, duration_ms: 24000,
  failure_class: "content_rejected", details: {}, stages: [
    { event: "submitted", at: now - 24 },
    { event: "stage", detail: "draw_edit", status: "started", attempt: 2, at: now - 6 },
    { event: "stage", detail: "draw_edit", status: "failed", attempt: 2, at: now - 1 },
    { event: "failed", at: now },
  ],
};
const pluginName = "fixture-mobile-config";
const pluginRow = {
  name: pluginName, nb_plugin_name: pluginName, module: pluginName, resolved_plugin_id: pluginName,
  resolved_module: pluginName, metadata: { name: "模拟插件配置" }, load_role: "hub", loaded_in_process: true,
  has_config: true, configurable: true, help_visible: true, help_ignored: false, help_hidden: false,
  globally_disabled: false, global_disable_protected: false, plugin_source: "local", plugin_source_dir: null,
  plugin_version: null, extra_package: null, uninstallable: false, uninstall_kind: null, uninstall_target: null,
  deps_missing: [], avatar: null, icon: null, cover: null, catalog_process_role: "hub", expected_in_catalog_process: true,
};
const configField = (name, label, kind, current, extra = {}) => ({
  name, label, kind, current, default: current, required: false, description: "测试配置说明", env_key: name, ...extra,
});
const pluginFields = [
  configField("enabled", "功能开启", "bool", true),
  configField("unlimited", "不限每日次数", "bool", false),
  configField("priority", "指令优先级", "int", 5),
  configField("daily", "每日免费次数", "int", 1),
  configField("cooldown", "群冷却（秒）", "int", 3),
  configField("concurrency", "全局并发上限", "int", 18),
  configField("mode", "处理级别", "enum", "1", { choices: ["1", "2", "3", "4", "5"] }),
  configField("scale", "输出级别", "enum", "1", { choices: ["1", "2", "3", "4", "5"] }),
  configField("long_mode", "详细策略", "enum", "1", { choices: ["1", "2", "3", "4", "5"], choice_labels: { "1": "特别长的策略说明，需要保留整行" } }),
  configField("endpoint", "服务地址", "string", "https://example.invalid/api"),
  configField("token", "访问密钥", "string", "fixture-secret", { secret: true }),
  configField("prompt", "提示词", "string", "保留整行", { multiline: true }),
  configField("ids", "群组列表", "json", [10001, 10002]),
];
const pluginConfig = { plugin: pluginName, module: pluginName, fields: pluginFields, field_groups: [
  { id: "limits", title: "运行参数", field_names: pluginFields.slice(0, 6).map(field => field.name) },
  { id: "service", title: "服务配置", field_names: pluginFields.slice(6).map(field => field.name) },
] };
const mib = 1024 * 1024;
const dbModes = {
  sqlite: {
    overview: { backend: "sqlite", tables: [{ table: "message", count: 123 }] },
    storage: { backend: "sqlite", scope: "sqlite_files", total_bytes: 8 * mib, known_table_bytes: 3 * mib,
      tables_complete: true, measured_at: now, sqlite_files: { database_bytes: 6 * mib, wal_bytes: 2 * mib, shm_bytes: 0 },
      tables: [{ name: "message", size_bytes: mib }, { name: "llm_memory_entry", size_bytes: 2 * mib }] },
    expected: "8.00 MB",
  },
  postgres: {
    overview: { backend: "postgres", tables: [{ table: "message", count: 123, count_estimated: true }] },
    storage: { backend: "postgresql", scope: "managed_objects", total_bytes: 3 * mib, known_table_bytes: 3 * mib,
      tables_complete: true, measured_at: now,
      tables: [{ name: "message", size_bytes: mib }, { name: "llm_memory_entry", size_bytes: 2 * mib }] },
    expected: "3.00 MB",
  },
  mongodb: {
    overview: { backend: "mongodb", collections: [{ name: "message", document: "Message", count: 123, count_estimated: true }] },
    storage: { backend: "mongodb", scope: "managed_objects", total_bytes: null, known_table_bytes: mib,
      tables_complete: false, measured_at: now,
      tables: [{ name: "message", size_bytes: mib }, { name: "llm_memory_entry", size_bytes: null }] },
    expected: "≥1.00 MB",
  },
  legacy: {
    overview: { backend: "postgres", tables: [{ table: "message", count: 123 }] },
    storage: null, expected: "当前 Bot 版本不支持",
  },
};
const blacklistFixture = [
  { id: 1, target_type: "user", target_id: 1234567, action: "ban", reason: "推广广告", operator: "webui", created_at: now - 300 },
  { id: 2, target_type: "user", target_id: 1234567890, action: "ban", reason: "Bot 被踢出群聊", operator: "system:kick_me", created_at: now - 600 },
  { id: 3, target_type: "group_user", target_id: 123456789, group_id: 876543210, action: "ban", reason: "持续辱骂", operator: "system:rage", created_at: now - 900 },
];
const repeaterArchiveRow = {
  group_id: 20002, bot_id: 10001, user_id: 30003, message_id: -456, at: now - 3600, total_ms: 504.46, complete_origin: true,
  outcome: "miss", learn: "enqueued", learn_ms: 505.88,
  steps: [
    { stage: "ingress", ms: 80.79, end_ms: 80.79, reason: "" },
    { stage: "dispatch", ms: 180.3, end_ms: 261.09, reason: "" },
    { stage: "gate", ms: 0.47, end_ms: 261.56, reason: "accepted" },
    { stage: "db_find", ms: 152.39, end_ms: 413.95, reason: "" },
    { stage: "candidate", ms: 90.51, end_ms: 504.46, reason: "none" },
  ],
  trigger_preview: { text: "归档关键词：模拟复读消息", remaining_ms: 82800000 },
};
const repeaterArchiveRows = [repeaterArchiveRow, {
  ...repeaterArchiveRow, message_id: -457, at: now - 3700, outcome: "sent",
  trigger_preview: { text: "归档关键词：另一条模拟消息", reply_text: "已投递的复读正文", remaining_ms: 82700000 },
}, {
  ...repeaterArchiveRow, message_id: -458, at: now - 3800, outcome: "miss",
  trigger_preview: { text: "归档关键词：第三条模拟消息", remaining_ms: 82600000 },
}];
const fixtures = {
  "/common-config/llm/providers": {
    providers: [
      { id: "cpa", kind: "remote", enabled: true, base_url: "https://example.invalid/v1", default_model: "gpt-6.1-terra", task_models: {} },
      { id: "ds", kind: "remote", enabled: true, base_url: "https://example.invalid/v1", default_model: "deepseek-flash", task_models: {} },
    ],
    routing: { tasks: { llm_chat: "cpa" }, task_backups: { llm_chat: "ds" }, task_backup_models: { llm_chat: "deepseek-flash" }, chain_fallback: [], cost_currency: "CNY", route_source: "tasks" },
  },
  "/common-config/llm/local-routing": {},
  "/git-mirror/info": {
    update_network: { mode: "custom", proxy_url: "http://127.0.0.1:7897" },
    preferred_id: "github", custom_proxy_prefix: "", scopes: { bot: "", webui: "", community: "" },
    available_mirrors: [{ id: "github", label: "GitHub（默认）", type: "default" }], targets: [], plugins: [],
  },
  "/repeater-metrics": { day_key: today, group_messages: 200, counters: { learn_enqueued: 100 }, recent: [], timings: {}, latency: {}, lanes: {} },
  "/repeater-metrics/trace": { archived: true, preview_enabled: true, timeline: repeaterArchiveRow,
    stages: { learn: "enqueued", gate: "accepted", candidate: "none", agent_speak: "skip:ambient_no_topic" },
    message_preview: { source: "归档关键词：模拟复读消息", delivered: [], more: false, remaining_ms: 82800000 } },
  "/health": health,
  "/system/restart-availability": { restart_available: true, deployment_mode: "dev_clone" },
  "/instances": instances,
  "/community-stats": { deployments_total: 25, deployments_online: 5, bots_online_sum: 12 },
  "/corpus-status": { deployment: { community_stats_enabled: true }, sources: {}, control_plane: { enabled: true } },
  "/bots": bots,
  "/group-configs": [{ group_id: 876543210, blocked_user_ids: [123456789] }],
  "/friend-list": { self_id: "10001", friends: [{ user_id: 123456789, nickname: "好友", remark: "long".repeat(24) }] },
  "/request-overview": { bots: [{ ...bots[0], pending_friend_requests: [{ user_id: 123456789, nickname: "申请人" }],
    doubt_friend_requests: [], pending_group_requests: [{ group_id: 876543210, user_id: 123456789, sub_type: "add", comment: "long".repeat(24) }] }] },
  "/group-list": { self_id: "10001", connection_key: "mock:bot", adapter: "OneBot V11", groups: [{ group_id: 876543210, group_name: "模拟测试群", member_count: 30, max_member_count: 100 }], limit: 1000, truncated: false, error: null },
  "/bot-configs": instances.db_bot_configs,
  "/bot-configs/10001": { account: 10001, message_scrub_extra: ["示例"] },
  "/group-configs/876543210": { group_id: 876543210, roulette_mode: 0, disabled_plugins: [], message_scrub_extra: [] },
  "/common-config/message_scrub": {
    plugin: "message_scrub", module: "message_scrub",
    fields: [{ name: "scrub_lexicon_extra", label: "追加敏感词", kind: "str", required: false,
      description: "", env_key: "PALLAS_SCRUB_LEXICON_EXTRA", default: "", current: "示例全局词" }],
  },
  "/user-configs": [{ user_id: 1234567, banned: true, banned_at: now - 300 }, { user_id: 1234567890, banned: true, banned_at: now - 600 }],
  "/db/blacklist-audit/latest": blacklistFixture,
  "/auth/setup-status": { requires_setup: false, default_password_active: false },
  "/home/overview": { compact: true, bots, instances, plugins: [pluginRow] },
  "/system/runtime": {
    sampled_at: now, boot_time: now - 3 * 86400, docker: null,
    cpu_model: "Test CPU", cpu_percent: 20, cpu_per_core: [20, 30, 10],
    memory: { total: 64 * 1024 ** 3, used: 32 * 1024 ** 3, percent: 50, available: 32 * 1024 ** 3 },
    disk: { total: 512 * 1024 ** 3, used: 480 * 1024 ** 3, free: 32 * 1024 ** 3, percent: 93.75 },
    bot: { started_at: now - 3600, memory_uss: 8 * 1024 ** 3,
      disk: { bytes: 96 * 1024 ** 3, allocated: true, same_disk: true, complete: true } },
  },
  "/plugins": [pluginRow],
  [`/plugins/${pluginName}/config`]: pluginConfig,
  "/plugins/pb_protocol/config": {
    plugin: "pb_protocol", module: "pb_protocol",
    fields: [configField("pallas_protocol_github_token", "GitHub 下载令牌", "string", "fixture-token", { secret: true })],
  },
  "/config-search-index": { complete: true, fields: [
    { scope: "core", source: "pb_core", source_label: "基础配置", name: "smtp_server", label: "邮件服务器",
      description: "邮件服务器地址", env_key: "SMTP_SERVER", group: "邮件通知", surface: "" },
  ] },
  "/plugins/pb_core/config/history": [],
  "/plugins/repeater/config/history": [],
  "/plugins/pb_core/config": {
    plugin: "pb_core", module: "pb_core",
    fields: [
      configField("command_start", "命令前缀", "json", ["/"], { ui_tier: "common" }),
      configField("smtp_server", "邮件服务器", "string", ""),
      configField("scrub_lexicon_extra", "追加敏感词", "str", "示例全局词", { ui_tier: "common" }),
    ],
    field_groups: [
      { id: "command_start", title: "命令前缀", field_names: ["command_start"] },
      { id: "mail", title: "邮件通知", field_names: ["smtp_server"] },
      { id: "message_scrub__keywords", area: "message_scrub", area_title: "消息审查", title: "关键词与本地词表", field_names: ["scrub_lexicon_extra"] },
    ],
  },
  "/plugins/repeater/config": {
    plugin: "repeater", module: "repeater",
    fields: [
      configField("answer_threshold", "接话门槛", "int", 3, { ui_tier: "common",
        ui_widget: { kind: "answer_frequency", presets: [{ label: "适中", threshold: 3, weights: [7, 23, 70] }] } }),
      configField("answer_threshold_weights", "接话权重", "json", [7, 23, 70], { ui_tier: "common" }),
      configField("sticker_followup_rate", "追加表情包概率", "float", 0.12, { ui_tier: "common", ui_widget: "percent" }),
      configField("diagnostic_message_preview", "实时正文", "bool", false),
      configField("diagnostic_message_archive", "本地归档", "bool", true),
    ],
    field_groups: [
      { id: "answer", area: "接话与复读", title: "接话", field_names: ["answer_threshold", "answer_threshold_weights"] },
      { id: "sticker", area: "表情与互动", title: "追加表情包", field_names: ["sticker_followup_rate"] },
    ],
  },
  "/plugins/official-extensions": [],
  "/plugins/community-store": { plugins: [] },
  "/preferences/bot-favorites": { initialized: true, accounts: [] },
  "/console-daily-stats": {
    rows: [{ date: today, self_id: "10001", received: 100, sent: 20, matcher_runs: 60, api_calls: 8, active_groups: 2 }],
    live_today: { 10001: { received: 100, sent: 20, matcher_runs: 60 } },
    server_date: today,
    group_metrics: { dag: 2, mag: 4, dag_mag_ratio: 0.5, mag_days: 30 },
  },
  "/llm/task-body-setting": { enabled: true, retention_hours: 24 },
  "/llm/chat-turns": {
    total: 2, count: 2, offset: 0, truncated: false, counts: { sent: 20, partial: 2, skip: 12, silent: 2, failed: 1, incomplete: 3 },
    items: [
      { turn_id: "a".repeat(32), state: "sent", bot_id: 10001, group_id: 20002, user_id: 30003, started_at: new Date(now * 1000).toISOString(), updated_at: new Date(now * 1000).toISOString(),
        event_count: 5, last_event: { layer: "execution", stage: "delivery", decision: "sent", reason: "delivery_complete", ts: new Date(now * 1000).toISOString(), metrics: {} },
        trigger_preview: { text: "聊天请求示例", reply_text: "实际聊天回复", expires_at: now + 3600 } },
      { turn_id: "b".repeat(32), state: "skip", started_at: new Date(now * 1000).toISOString(), updated_at: new Date(now * 1000).toISOString(),
        event_count: 1, last_event: { layer: "perception", stage: "speak", decision: "skip", reason: "back_and_forth", ts: new Date(now * 1000).toISOString(), metrics: {} },
        trigger_preview: { text: "触发内容示例", expires_at: now + 3600 } },
    ],
  },
  ["/llm/chat-turns/" + "a".repeat(32)]: {
    turn_id: "a".repeat(32), state: "sent", bot_id: 10001, group_id: 20002, user_id: 30003,
    event_count: 5, started_at: new Date(now * 1000).toISOString(), updated_at: new Date(now * 1000).toISOString(),
    last_event: { layer: "execution", stage: "delivery", decision: "sent", reason: "delivery_complete", ts: new Date(now * 1000).toISOString(), metrics: {} },
    events: [
      { layer: "perception", stage: "ingress", decision: "accepted", reason: "handler_entered", ts: new Date(now * 1000).toISOString(), metrics: {} },
      { layer: "perception", stage: "speak", decision: "proceed", reason: "ambient", signals: ["ambient_batch_3"], ts: new Date(now * 1000).toISOString(), metrics: { latency_ms: 125 } },
      { layer: "cognition", stage: "cognition", decision: "proceed", reason: "light_help", speak_trigger: "to_me", signals: ["relationship"], ts: new Date(now * 1000).toISOString(), metrics: {} },
      { layer: "decision", stage: "decision", decision: "proceed", reason: "reply", speak_trigger: "to_me", factors: ["rule", "plain"], ts: new Date(now * 1000).toISOString(), metrics: { latency_ms: 0 } },
      { layer: "execution", stage: "delivery", decision: "sent", reason: "delivery_complete", ts: new Date(now * 1000).toISOString(), metrics: {} },
    ], truncated: false, body: { input_text: "聊天请求示例", output_text: "实际聊天回复", expires_at: now + 3600 },
  },
  "/llm/media-tasks": { scope: { bot_id: null, group_id: null }, state: "all", counts: { all: 1, succeeded: 0, failed: 1, timeout: 0, interrupted: 0, active: 0 }, items: [failedDraw], total: 1, count: 1, offset: 0, limit: 20 },
  "/llm/media-tasks/fixture-failed-draw": { ...failedDraw, body: { input_text: "测试绘图需求：白色山茶花", expires_at: now + 3600,
    references: ["帕拉斯", "庄方宜"].map(name => ({ name, thumbnail: "data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA" })) } },
  "/logs": { entries: [{ id: 1, time: "2026-12-23 12:00:00", level: "info", scope: "hub", message: "unrelated current log" }], lines: [], max: 200, log_sources: ["hub", "work"], sharded_logs: false },
  "/log-errors": { log_error_log: [{ rpc: false, at: now, plugin: "task/media", exc_type: "TaskError", message: "媒体任务失败 [任务 fixture-failed-draw]", traceback: "任务 ID：[fixture-failed-draw]" }] },
  "/message-stats": { total_sent: 20, total_received: 100, bots: [] },
  "/plugin-run-stats": { bots: [] },
  "/update/git/bot/status": { deployment_mode: "dev_clone", git_available: true, update_track: "branch",
    current_branch: "dev", update_branch: "dev", upstream_ref: "origin/dev", commits_behind: 1, restart_available: true },
  "/update/git/bot/history": { mode: "commit", branch: "dev", items: [
    { kind: "commit", ref: "abcdef0123456789", short_ref: "abcdef0", relation: "descendant", is_latest: true, date: "2026-12-27 09:50:00", message: "fix(update): 优化提交历史与更新体验" },
    { kind: "commit", ref: "e1144a9876543210", short_ref: "e1144a9", relation: "current", is_head: true, date: "2026-12-26 18:00:00", message: "refactor(llm): 回复决策由任务模型配置启用" },
    { kind: "commit", ref: "234567890abcdeff", short_ref: "2345678", relation: "ancestor", date: "2026-12-25 16:00:00", message: "fix: 回退测试" },
  ] },
  "/update/jobs/history": [{ job_id: "prior", kind: "bot", phase: "done", activation: "mismatch",
    previous_version: "v4.7.1", created_at: now, result: { target_commit: "a".repeat(40), recovery_ref: `refs/pallas/updates/${"b".repeat(32)}` } }],
  "/update/check-all": {
    checked_at: now,
    webui: { current_tag: "dev-c1324ad", latest_tag: "v1.1.2", has_update: false, sources: ["github", "ghproxy-net"], elapsed_ms: 1234 },
    bot: { deployment_mode: "dev_clone", update_track: "branch", current_branch: "dev", update_branch: "dev",
      current_commit: "e1144a9", latest_commit: "e1144a9", has_update: false, git_available: true, sources: ["github"], elapsed_ms: 1130 },
  },
};
const fallback = { bots: [], items: [], tasks: [], rows: [], entries: [], groups: [], plugins: [], count: 0, total: 0, config: {}, fields: [], summary: {}, series: [], logs: [], enabled: false, initialized: true, accounts: [], requires_setup: false };
const mime = { ".js": "application/javascript", ".css": "text/css", ".html": "text/html", ".json": "application/json", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".ico": "image/x-icon" };

async function assertTaskRecordColumns(list, width) {
  const rows = await list.locator(".task-record-columns").evaluateAll(columns => columns.map(el => {
    const [diagnosis, body] = [...el.children];
    const a = diagnosis.getBoundingClientRect();
    const b = body.getBoundingClientRect();
    const container = el.closest(".ai-task-content");
    const style = getComputedStyle(container);
    const stacked = container.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) <= 560;
    return { stacked, columnWidth: a.width, aligned: stacked
      ? a.bottom <= b.top + 1 && Math.abs(a.left - b.left) <= 1
      : a.right <= b.left && Math.abs(a.top - b.top) <= 1,
      overflow: el.scrollWidth - el.clientWidth };
  }));
  assert.ok(rows.length && rows.every(row => row.aligned && row.overflow <= 1 &&
    (row.stacked || row.columnWidth <= 120)), `task diagnosis layout ${width}px: ${JSON.stringify(rows)}`);
}

async function assertPinnedDetailHeader(page, detail) {
  const viewport = page.viewportSize();
  const header = detail.locator(".ai-task-detail-header");
  const before = await page.locator(".page-viewport__body").evaluate(el => el.scrollTop);
  try {
    // Short realistic viewport guarantees the detail fixture has scrollable content.
    await page.setViewportSize({ width: viewport.width, height: 500 });
    const metrics = await header.evaluate(el => {
      const root = el.closest(".page-viewport__body");
      const top = root.getBoundingClientRect().top;
      root.scrollTop = 0;
      const naturalTop = el.getBoundingClientRect().top - top;
      root.scrollTop = naturalTop + 64;
      const box = el.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return { offset: box.top - top, scrolled: root.scrollTop, naturalTop,
        sticky: getComputedStyle(el).position === "sticky", hit: el.contains(hit),
        background: getComputedStyle(el).backgroundColor };
    });
    assert.ok(metrics.sticky && metrics.hit && metrics.scrolled >= metrics.naturalTop + 16 &&
      Math.abs(metrics.offset) <= 1 && !metrics.background.endsWith(", 0)"),
      `detail toolbar remains pinned to the page scroll: ${JSON.stringify(metrics)}`);
  } finally {
    await page.setViewportSize(viewport);
    await page.locator(".page-viewport__body").evaluate((el, top) => { el.scrollTop = top; }, before);
  }
}

// Verify the liquid material on the real application, including the Safari-like
// narrow viewport, dock-only search, short landscape fallback and an actual drag.
async function checkVersionFeedback(page, theme) {
  const catalogRoute = url => url.origin === origin && url.pathname === "/pallas/api/update/webui/versions";
  const applyRoute = url => url.origin === origin && url.pathname === "/pallas/api/update/apply";
  let applyCount = 0;
  const failure = "模拟下载失败：镜像网络异常；请检查更新网络与镜像设置 · " + "fixture-long-diagnostic-".repeat(6);
  await page.route(catalogRoute, route => {
    const channel = new URL(route.request().url()).searchParams.get("channel") || "stable";
    const versions = Array.from({ length: 20 }, (_, i) => ({
      tag: channel === "dev" ? "dev-" + (20 - i).toString(16).padStart(8, "0") + "0".repeat(32) : `v1.0.${20 - i}`,
      compatible: true, published_at: "2026-12-28T00:00:00Z", notes: "# 测试更新说明",
    }));
    return route.fulfill({ json: { ok: true, data: { repo: "test/webui", current_tag: "v1.0.0", channel, versions, next_batch: null } } });
  });
  await page.route(applyRoute, route => {
    applyCount++;
    return route.fulfill({ json: { ok: true, data: { job_id: "fixture-version-update" } } });
  });
  try {
    for (const [width, height] of [[320, 700], [390, 844], [844, 390], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      await page.goto(origin + "/pallas/update", { waitUntil: "domcontentloaded" });
      await page.evaluate(() => {
        const Original = window.EventSource;
        window.EventSource = class {
          constructor(url, options) {
            if (!String(url).includes("/update/jobs/fixture-version-update/stream")) return new Original(url, options);
            window.__versionFeedbackStream = this;
          }
          close() {}
        };
      });
      await page.getByRole("button", { name: "选择版本", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "WebUI · 版本选择" });
      await dialog.getByRole("tab", { name: "开发版" }).click();
      await dialog.getByRole("radio").first().waitFor();
      await dialog.getByRole("button", { name: /切换至 开发版/ }).click();
      const feedback = dialog.locator(".version-select-dialog__feedback");
      await feedback.getByRole("progressbar").waitFor();
      assert.equal(await feedback.getByRole("progressbar").getAttribute("aria-valuenow"), null, "queued operation has no invented percent");
      await page.waitForFunction(() => typeof window.__versionFeedbackStream?.onmessage === "function");
      const send = (payload) => page.evaluate(data => window.__versionFeedbackStream.onmessage({ data: JSON.stringify(data) }), payload);
      await send({ type: "progress", phase: "running", message: "正在下载 WebUI", progress_percent: 42 });
      await page.waitForFunction(() => document.querySelector(".version-select-dialog__feedback [role=progressbar]")?.getAttribute("aria-valuenow") === "42");
      const body = dialog.locator(".version-select-dialog__body");
      await body.evaluate(el => { el.scrollTop = el.scrollHeight; });
      const pinned = await feedback.evaluate(el => {
        const dialog = el.closest(".version-select-dialog");
        const body = dialog.querySelector(".version-select-dialog__body");
        const footer = dialog.querySelector(".version-select-dialog__footer");
        const f = el.getBoundingClientRect(), d = dialog.getBoundingClientRect(), b = body.getBoundingClientRect(), foot = footer.getBoundingClientRect();
        return { visible: f.top >= d.top && f.bottom <= b.top + 1 && foot.bottom <= d.bottom + 1,
          scrollTop: body.scrollTop, listHeight: b.height, overflow: dialog.scrollWidth - dialog.clientWidth };
      });
      assert.ok(pinned.visible && pinned.scrollTop > 0 && pinned.listHeight > 0 && pinned.overflow <= 1,
        "progress must remain visible above scrolled long list " + JSON.stringify(pinned));
      await send({ type: "complete", phase: "failed", error: failure });
      await feedback.getByRole("alert").waitFor();
      assert.equal(await page.getByText(failure, { exact: true }).count(), 1, "same failure should only be shown once");
      assert.equal(await page.locator(".console-toast").filter({ hasText: failure }).count(), 0, "no duplicate toast");
      assert.equal(await feedback.getByRole("progressbar").count(), 0);
      const errorBounds = await feedback.evaluate(el => {
        const d = el.closest(".version-select-dialog").getBoundingClientRect();
        const f = el.getBoundingClientRect();
        const b = el.nextElementSibling.getBoundingClientRect();
        return f.top >= d.top && f.bottom <= b.top + 1 && el.scrollWidth <= el.clientWidth + 1;
      });
      assert.ok(errorBounds, "error stays pinned above list without horizontal clipping");
      if (process.env.UI_TEST_VERSION_SCREENSHOT_DIR && width === 390) {
        await page.screenshot({ path: path.join(process.env.UI_TEST_VERSION_SCREENSHOT_DIR, `version-feedback-${theme}.png`) });
      }
      await dialog.getByRole("button", { name: "取消" }).click();
      await dialog.waitFor({ state: "hidden" });
      console.log(`version feedback ${theme} ${width}×${height}: pinned progress/error, one message, safe retry and cancel`);
    }
    assert.equal(applyCount, 4);
  } finally {
    await page.unroute(catalogRoute);
    await page.unroute(applyRoute);
    await page.setViewportSize({ width: 1440, height: 900 });
  }
}

async function checkDefaultMobileDock(page, theme) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + "/pallas/", { waitUntil: "domcontentloaded" });
  const dock = page.locator(".shell-mobile-tabbar__dock");
  await dock.waitFor();
  const initial = await page.evaluate(() => {
    const el = document.documentElement;
    const dock = document.querySelector(".shell-mobile-tabbar__dock");
    const nav = dock.parentElement;
    const css = getComputedStyle(dock);
    const rect = nav.getBoundingClientRect();
    return { mode: el.dataset.mobileDock, surface: el.dataset.surface, gloss: css.backgroundImage,
      filter: css.backdropFilter, navFilter: getComputedStyle(nav).backdropFilter, bottomGap: innerHeight - rect.bottom,
      safe: rect.left > 0 && rect.right < innerWidth };
  });
  assert.equal(initial.mode, "liquid", "fresh phone defaults to liquid dock regardless of page theme");
  assert.equal(initial.surface, theme === "light" ? "solid" : "glass", "do not override existing page material");
  assert.notEqual(initial.gloss, "none");
  assert.ok(initial.filter.includes("blur(") && initial.safe && initial.bottomGap >= 10);
  assert.equal(initial.navFilter, "none", "avoid extra blur across the full-width navigation shell");
  for (const route of ["/tasks", "/charts", "/preferences", "/plugin-store", "/blacklist", "/media", "/logs", "/log-errors"]) {
    await page.goto(origin + "/pallas" + route, { waitUntil: "domcontentloaded" });
    const scroll = page.locator(".shell__main-inner .page-viewport__body, .log-errors-page__list-wrap, .logs-page__scroll").first();
    await scroll.waitFor();
    const geometry = await scroll.evaluate(el => {
      const nav = document.querySelector(".shell-mobile-tabbar").getBoundingClientRect();
      const shell = document.querySelector(".shell__main-inner");
      const main = shell.getBoundingClientRect();
      const target = el.matches(".logs-page__scroll") ? el.querySelector(".log-virtual-feed, .pre-block--logs-tall") || el : el;
      target.scrollTop = target.scrollHeight;
      const last = target.lastElementChild?.getBoundingClientRect();
      return { bottom: el.getBoundingClientRect().bottom, navTop: nav.top, mainBottom: main.bottom,
        shellPadding: getComputedStyle(shell).paddingBottom, endPadding: parseFloat(getComputedStyle(target).paddingBottom),
        lastBottom: last?.bottom, raw: target.matches("pre") };
    });
    assert.ok(geometry.bottom > geometry.navTop + 25 && geometry.shellPadding === "0px", route + " scroll surface should extend behind the dock " + JSON.stringify(geometry));
    assert.ok(geometry.endPadding >= 78, route + " scroll end should reserve dock clearance " + JSON.stringify(geometry));
    if (!geometry.raw && geometry.lastBottom != null) assert.ok(geometry.lastBottom <= geometry.navTop + 1, route + " final content must scroll fully above dock " + JSON.stringify(geometry));
  }
  await page.goto(origin + "/pallas/preferences", { waitUntil: "domcontentloaded" });
  const group = page.getByRole("group", { name: "手机底栏（本机）" });
  const flat = group.getByRole("button", { name: "贴边" });
  await flat.click();
  await page.waitForFunction(() => document.documentElement.dataset.mobileDock === "flat");
  assert.equal(await page.locator(".shell-mobile-tabbar__lens").evaluate(el => getComputedStyle(el).display), "none");
  assert.ok(await page.locator(".shell__main-inner").evaluate(el => parseFloat(getComputedStyle(el).paddingBottom) > 50), "flat dock reserves full-width footer in outer shell");

  await page.reload({ waitUntil: "domcontentloaded" });
  await group.getByRole("button", { name: "贴边", pressed: true }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.surface), initial.surface);
  await group.getByRole("button", { name: "悬浮液态" }).click();
  await page.waitForFunction(() => document.documentElement.dataset.mobileDock === "liquid");
  assert.equal(await page.getByRole("button", { name: "全局搜索", exact: true }).count(), 1);
  await page.reload({ waitUntil: "domcontentloaded" });
  await group.getByRole("button", { name: "悬浮液态", pressed: true }).waitFor();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.getByRole("navigation", { name: "底部导航" }).waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "全局搜索", exact: true }).waitFor();
  await page.setViewportSize({ width: 1440, height: 900 });
  console.log(`default dock ${theme}: existing panel style preserved, real default, persisted flat override and restored liquid dock`);
}

async function checkLiquidSurface(page, theme) {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(origin + "/pallas/", { waitUntil: "domcontentloaded" });
  const originalPrefs = await page.evaluate(() => {
    const key = "pallas_console_prefs_v1";
    const raw = localStorage.getItem(key);
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(raw || "{}"),
      surfaceStyle: "liquid", glassBlur: 12, cardGlassOpacity: 0.25, motionPreference: "standard" }));
    return raw;
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.documentElement.dataset.surfaceStyle === "liquid" && document.documentElement.dataset.surface === "solid");
  await page.locator(".home-kpi-bar").waitFor();
  for (const [width, height] of [[320, 700], [402, 681], [768, 800], [844, 390], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    const dockVisible = width < 768 && height >= 540;
    const search = page.getByRole("button", { name: width < 1024 ? "全局搜索" : "打开快速导航", exact: true });
    await search.waitFor();
    assert.equal(await search.count(), 1, theme + " duplicate global search");
    const geometry = await page.evaluate(() => {
      const css = (selector) => {
        const element = document.querySelector(selector);
        if (!element) return null;
        const box = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: box.width, height: box.height,
          bg: style.backgroundColor, image: style.backgroundImage, filter: style.backdropFilter,
          shadow: style.boxShadow, outline: getComputedStyle(element, "::before").content };
      };
      const root = document.documentElement;
      const ordinary = () => [".shell__bg", ".home-kpi-bar", ".home-card", ".shell__sidebar", ".shell__mobile-topbar", ".shell__mobile-topbar-menu", ".home-acct-pending-pill", ".shell__nav-link.is-router-active"].map(css);
      const liquidOrdinary = ordinary();
      root.dataset.surfaceStyle = "solid";
      const solidOrdinary = ordinary();
      root.dataset.surfaceStyle = "liquid";
      return { doc: document.documentElement.scrollWidth - innerWidth, liquidOrdinary, solidOrdinary,
        background: css(".shell__bg"), panel: css(".home-kpi-bar"),
        menu: css(".shell__mobile-topbar-menu"), dock: css(".shell-mobile-tabbar__dock"),
        search: css(".shell-mobile-tabbar__search"), topSearch: css(".shell__mobile-topbar [aria-label='全局搜索']") };
    });
    assert.ok(geometry.doc <= 1 && geometry.panel.bg !== "rgba(0, 0, 0, 0)", "liquid panel must be visible " + JSON.stringify(geometry));
    assert.equal(geometry.panel.filter, "none", "ordinary panels must not blur in dock mode");
    assert.deepEqual(geometry.liquidOrdinary, geometry.solidOrdinary, "non-dock surfaces must be identical to solid mode");
    if (width < 1024) {
      assert.ok(geometry.menu.width >= 44 && geometry.menu.height >= 44);
      assert.equal(geometry.menu.outline, "none", "top menu must not get a second glass lens");
      assert.equal(geometry.menu.shadow, "none", "top menu must not get a second surface");
    }
    if (dockVisible) {
      assert.equal(geometry.topSearch, null, "top search must not render with dock");
      assert.equal(geometry.dock.height, geometry.search.height, "dock and separate search must align");
      assert.ok(geometry.search.width >= 44 && geometry.dock.left >= 0 && geometry.search.right <= width);
      assert.ok(geometry.dock.filter.includes("blur(") && geometry.dock.image !== "none");
      assert.ok(geometry.search.image !== "none" && geometry.search.bg !== "rgba(0, 0, 0, 0)");
    } else {
      assert.equal(geometry.dock, null, "dock rendered outside its viewport");
      if (width < 1024) assert.ok(geometry.topSearch?.width >= 40, "no search fallback");
    }
    const dialog = page.getByRole("dialog", { name: "全局搜索" });
    await search.hover();
    await page.mouse.down();
    await page.mouse.move(width / 2, height / 2);
    await page.mouse.up();
    assert.equal(await dialog.isVisible(), false, "releasing outside cancels search");
    const box = await search.boundingBox();
    await search.click({ position: { x: 5, y: box.height / 2 } });
    await dialog.waitFor();
    const field = dialog.getByRole("combobox", { name: "全局搜索" });
    await page.waitForFunction(() => document.activeElement?.getAttribute("role") === "combobox");
    assert.ok(await field.isVisible());
    assert.equal(await dialog.evaluate(el => getComputedStyle(el).backdropFilter), "none", "search should have a readable opaque surface");
    const longQuery = "测试🔍" + "a".repeat(256);
    await field.fill(longQuery);
    assert.equal(await field.inputValue(), longQuery);
    const close = dialog.getByRole("button", { name: "关闭全局搜索" });
    await close.click({ trial: true });
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "long query overflows search dialog");
    await field.fill("");
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await page.waitForFunction(trigger => document.activeElement === trigger, await search.elementHandle());
    if (process.env.UI_TEST_LIQUID_SCREENSHOT_DIR && [402, 1440].includes(width)) {
      await page.evaluate(() => document.activeElement?.blur());
      await page.screenshot({ path: path.join(process.env.UI_TEST_LIQUID_SCREENSHOT_DIR, `liquid-${theme}-${width}.png`) });
    }
    console.log(`liquid dock ${theme} ${width}×${height}: solid page surfaces, one search, focus, dock geometry`);
  }
  // Shared cards & fields on representative governance, statistics, task and configuration routes.
  await page.setViewportSize({ width: 402, height: 681 });
  for (const [route, heading] of [["charts", "数据看板"], ["tasks", "任务"], ["settings", "基础配置"], ["logs", "运行日志"]]) {
    await page.goto(origin + "/pallas/" + route, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: new RegExp("^" + heading) }).first().waitFor();
    await page.waitForFunction(() => document.documentElement.dataset.surfaceStyle === "liquid");
    assert.equal(await page.getByRole("button", { name: "全局搜索", exact: true }).count(), 1);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), route + " liquid overflow");
    const surfaces = await page.evaluate(() => {
      const root = document.documentElement;
      const styles = () => Array.from(document.querySelectorAll(".panel, .ui-card, .ui-surface-card, .chrome-tools, .shell__mobile-topbar, .console-control")).filter(el => el.getBoundingClientRect().width > 0).map(el => {
        const css = getComputedStyle(el);
        return [css.background, css.border, css.boxShadow, css.backdropFilter, css.borderRadius];
      });
      const liquid = styles();
      root.dataset.surfaceStyle = "solid";
      const solid = styles();
      root.dataset.surfaceStyle = "liquid";
      return { liquid, solid };
    });
    assert.deepEqual(surfaces.liquid, surfaces.solid, route + " ordinary surfaces differ from solid");
    if (process.env.UI_TEST_LIQUID_SCREENSHOT_DIR && route !== "logs") {
      await page.screenshot({ path: path.join(process.env.UI_TEST_LIQUID_SCREENSHOT_DIR, `liquid-${theme}-${route}.png`) });
    }
  }
  // Liquid effects intentionally remain on two small controls, not their parent surfaces.
  await page.goto(origin + "/pallas/tasks?tab=media", { waitUntil: "domcontentloaded" });
  const chatTab = page.getByRole("tab", { name: "聊天回合" });
  await chatTab.waitFor();
  await chatTab.click();
  await page.waitForFunction(() => {
    const active = [...document.querySelectorAll(".seg-tabs__trigger[data-state='active']")].find(el => el.textContent === "聊天回合");
    const indicator = active?.parentElement?.querySelector(".seg-tabs__indicator[data-ready='true']");
    if (!active || !indicator) return false;
    const a = active.getBoundingClientRect();
    const b = indicator.getBoundingClientRect();
    return Math.abs(a.left - b.left) < 1 && Math.abs(a.width - b.width) < 1 && Math.abs(a.top - b.top) < 1;
  });
  const tabMaterial = await chatTab.evaluate(el => {
    const indicator = el.parentElement.querySelector(".seg-tabs__indicator");
    const css = getComputedStyle(indicator);
    const material = { gloss: css.backgroundImage, blur: css.backdropFilter, color: getComputedStyle(el).color };
    document.documentElement.dataset.surfaceStyle = "solid";
    const solidText = getComputedStyle(el).color;
    document.documentElement.dataset.surfaceStyle = "liquid";
    return { ...material, solidText };
  });
  assert.notEqual(tabMaterial.gloss, "none", "selected tab only gets a specular rim");
  assert.equal(tabMaterial.blur, "none", "tabs never blur their background");
  assert.equal(tabMaterial.color, tabMaterial.solidText, "selected text keeps its original semantic contrast");
  await page.goto(origin + "/pallas/preferences", { waitUntil: "domcontentloaded" });
  const switchInput = page.locator("#prefs-update-changelog");
  const switchLabel = page.locator("label.console-bool-switch:has(#prefs-update-changelog)");
  await switchLabel.scrollIntoViewIfNeeded();
  const switchState = () => switchLabel.evaluate(el => {
    const track = el.querySelector(".console-bool-switch__track");
    const thumb = el.querySelector(".console-bool-switch__thumb");
    const t = track.getBoundingClientRect();
    const b = thumb.getBoundingClientRect();
    const css = getComputedStyle(thumb);
    return { checked: el.querySelector("input").checked, width: t.width, height: t.height,
      offset: b.left - t.left, contained: b.left >= t.left && b.right <= t.right,
      gloss: css.backgroundImage, blur: css.backdropFilter, transition: css.transitionDuration };
  });
  const beforeSwitch = await switchState();
  assert.notEqual(beforeSwitch.gloss, "none");
  assert.equal(beforeSwitch.blur, "none");
  assert.match(beforeSwitch.transition, /0\.15s/);
  await switchInput.focus();
  await page.keyboard.press("Space");
  await page.waitForFunction(old => {
    const el = document.getElementById("prefs-update-changelog");
    if (!el || el.checked === old) return false;
    const thumb = el.parentElement.querySelector(".console-bool-switch__thumb");
    const track = el.parentElement.querySelector(".console-bool-switch__track");
    return Math.abs(thumb.getBoundingClientRect().left - track.getBoundingClientRect().left - (el.checked ? 22 : 4)) < 0.8;
  }, beforeSwitch.checked);
  const afterSwitch = await switchState();
  assert.notEqual(afterSwitch.checked, beforeSwitch.checked);
  assert.equal(afterSwitch.width, beforeSwitch.width);
  assert.equal(afterSwitch.height, beforeSwitch.height);
  assert.ok(afterSwitch.contained && Math.abs(Math.abs(afterSwitch.offset - beforeSwitch.offset) - 18) < 1);
  assert.equal(await switchInput.evaluate(el => el === document.activeElement), true, "keyboard focus stays on the switch");
  await page.keyboard.press("Space");
  await page.waitForFunction(old => document.getElementById("prefs-update-changelog")?.checked === old, beforeSwitch.checked);
  const controlMedia = await page.context().newCDPSession(page);
  await controlMedia.send("Emulation.setEmulatedMedia", { features: [
    { name: "prefers-reduced-motion", value: "reduce" },
    { name: "prefers-reduced-transparency", value: "reduce" },
  ] });
  const plainSwitch = await switchState();
  assert.equal(plainSwitch.gloss, "none");
  assert.equal(plainSwitch.transition, "0s");
  await controlMedia.send("Emulation.setEmulatedMedia", { features: [] });
  await controlMedia.detach();
  if (process.env.UI_TEST_LIQUID_SCREENSHOT_DIR) {
    await switchLabel.locator("..").screenshot({ path: path.join(process.env.UI_TEST_LIQUID_SCREENSHOT_DIR, `liquid-${theme}-switch.png`) });
  }
  console.log("localized liquid " + theme + ": switches slide with stable geometry and keyboard focus; tabs keep a single accent indicator");
  await page.goto(origin + "/pallas/", { waitUntil: "domcontentloaded" });
  const nav = page.getByRole("navigation", { name: "底部导航" });
  await nav.waitFor();
  const first = await nav.getByRole("link", { name: "仪表盘" }).boundingBox();
  const more = await nav.getByRole("button", { name: "更多" }).boundingBox();
  await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2);
  await page.mouse.down();
  await page.mouse.move(more.x + more.width / 2, more.y + more.height / 2, { steps: 12 });
  assert.equal(await nav.locator(".shell-mobile-tabbar__dock").getAttribute("data-lifted"), "true", "live lens during drag");
  await page.mouse.up();
  const drawer = page.getByRole("dialog", { name: "主导航" });
  await drawer.waitFor();
  await page.keyboard.press("Escape");
  await drawer.waitFor({ state: "hidden" });
  await page.waitForFunction(() => document.activeElement?.textContent?.trim() === "更多");
  // A reduced transparency environment prefers opaque panels/dock and no filter.
  const media = await page.context().newCDPSession(page);
  await media.send("Emulation.setEmulatedMedia", { features: [
    { name: "prefers-reduced-motion", value: "reduce" },
    { name: "prefers-reduced-transparency", value: "reduce" },
  ] });
  assert.ok(await page.evaluate(() => matchMedia("(prefers-reduced-transparency: reduce)").matches));
  const fallback = await page.locator(".shell-mobile-tabbar__dock").evaluate(el => {
    const sample = document.createElement("span");
    sample.style.background = "var(--bg-card)";
    el.append(sample);
    const result = { filter: getComputedStyle(el).backdropFilter, bg: getComputedStyle(el).backgroundColor,
      expected: getComputedStyle(sample).backgroundColor };
    sample.remove();
    return result;
  });
  assert.equal(fallback.filter, "none");
  assert.equal(fallback.bg, fallback.expected, "reduced transparency must be opaque");
  await media.send("Emulation.setEmulatedMedia", { features: [] });
  await media.detach();
  await page.emulateMedia({ reducedMotion: "reduce" });
  console.log("liquid " + theme + ": shared routes, drag-to-More, reduced transparency");
  await page.evaluate(raw => localStorage.setItem("pallas_console_prefs_v1", raw), originalPrefs);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.setViewportSize({ width: 1440, height: 900 });
}

async function checkMediaPolish(page, theme) {
  const archiveRow = { id: "media-polish-image", created_at: now, bot_id: "10001", group_id: "20002", user_id: "30003", size: 100 };
  const mediaFixtures = {
    "/ai-extension/install/status": { ai_root: "/srv/pallas/Pallas-Bot-AI", detected: true, layout: "managed", bootstrap_ready: true, is_managed: true, can_bootstrap: true, can_update: true, can_select_root: true, has_update: false },
    "/ai-extension/runtime/status": { layout: "managed", running: true, can_manage: true, health: { ok: true }, endpoint: { host: "127.0.0.1", port: 9099 }, services: { api: { running: true }, worker: { running: true } }, callback: { aligned: false, can_edit: true, host: "127.0.0.1", port: 8088, expected_host: "127.0.0.1", expected_port: 7969 } },
    "/ai-extension/config": { base_url: "http://127.0.0.1:9099", api_prefix: "/api", timeout_sec: 30 },
    "/ai-extension/install/jobs/latest": null,
    "/ai-extension/redis": { source: "file", editable: true, revision: "one", connection_ok: true, consumers_ok: false, endpoint: { scheme: "redis", host: "127.0.0.1", port: 6379, db: 0 }, conflict_sources: [] },
    "/ai-extension/readiness": { mode: "local", capability_preparation_supported: true, capabilities: [
      { id: "sing", label: "唱歌", state: "ready", checks: [] },
      { id: "tts", label: "牛牛说", state: "missing", checks: [{ id: "model", label: "音色模型", status: "missing", reason: "需要下载", required: true, action: "download_assets" }] },
      { id: "request", label: "点歌", state: "ready", checks: [] },
      { id: "play", label: "播放", state: "unknown", checks: [{ id: "queue", label: "任务队列", status: "unknown", reason: "待复检", required: true }] },
    ], preflight: [{ id: "queue", label: "队列", status: "failed", reason: "连接失败", required: true }] },
    "/common-config/llm/media-assets/download/jobs/active": null,
    "/common-config/llm/media-assets/status": { deploy_mode: "local", all_media_assets_ready: false, download_allowed: true, delete_allowed: true, assets: { "sing-model": { ready: true, path: "/models/sing" }, "voice-model": { ready: false, path: "/models/voice" } } },
    "/draw-archive": { total: 1, total_bytes: 100, items: [archiveRow] },
    "/plugins/draw/config": { plugin: "draw", module: "draw", fields: [
      configField("pallas_image_provider_id", "Provider", "string", "fixture-provider"), configField("pallas_image_primary_name", "主线路", "string", "主线路"),
      configField("pallas_image_base_url", "地址", "string", ""), configField("pallas_image_api_key", "密钥", "string", ""),
      configField("pallas_image_model", "模型", "string", "gpt-image-2"), configField("pallas_image_cost_per_image", "单价", "float", .04),
      configField("pallas_image_api_backends", "备线路", "json", []), configField("pallas_image_stats_cost_currency", "费用币种", "string", "USD"),
    ] },
  };
  const routeMatch = url => url.origin === origin && (Object.hasOwn(mediaFixtures, url.pathname.slice("/pallas/api".length)) || url.pathname === "/pallas/api/draw-archive/media-polish-image/image");
  const filterRequests = [];
  await page.route(routeMatch, async route => {
    const url = new URL(route.request().url());
    const key = url.pathname.slice("/pallas/api".length);
    assert.equal(route.request().method(), "GET", "media polish fixtures are read only");
    if (key === "/draw-archive") filterRequests.push(url.searchParams.get("group_id"));
    if (key.endsWith("/image")) return route.fulfill({ body: await readFile(path.join(dist, "assets/brand-avatar.png")), contentType: "image/png" });
    return route.fulfill({ json: { ok: true, data: mediaFixtures[key] } });
  });
  try {
    for (const width of [1440, 390, 320]) {
      filterRequests.length = 0;
      await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
      await page.goto(origin + "/pallas/media?panel=service", { waitUntil: "domcontentloaded" });
      await page.locator("#media-connect-runtime").waitFor();
      const columns = await page.evaluate(() => {
        const box = selector => document.querySelector(selector).getBoundingClientRect();
        const readiness = box(".media-readiness"), redis = box(".media-redis"), connect = box("#media-connect-runtime"), install = box("#media-install-runtime");
        return { readinessX: readiness.x, installX: install.x, redisX: redis.x, connectX: connect.x, gap: connect.top - redis.bottom, documentOverflow: document.documentElement.scrollWidth - innerWidth };
      });
      assert.equal(columns.documentOverflow, 0);
      assert.ok(Math.abs(columns.redisX - columns.connectX) <= 1 && columns.gap >= 0 && columns.gap <= 20, "connection follows Redis without an empty row");
      assert.equal(columns.installX, columns.readinessX);
      if (width === 1440) assert.ok(columns.redisX > columns.readinessX);
      else assert.equal(columns.redisX, columns.readinessX);
      if (process.env.UI_TEST_MEDIA_SHOTS && width !== 320) await page.screenshot({ path: path.join(process.env.UI_TEST_MEDIA_SHOTS, `service-${theme}-${width}.png`) });
      await page.goto(origin + "/pallas/media?panel=assets", { waitUntil: "domcontentloaded" });
      const search = page.getByRole("searchbox", { name: "搜索资产名称或路径" });
      await search.waitFor();
      await search.fill("voice");
      assert.equal(await page.getByText("sing-model", { exact: true }).count(), 0);
      await page.getByRole("button", { name: "清除搜索" }).click();
      await page.getByText("sing-model", { exact: true }).waitFor();
      assert.ok(await search.evaluate(el => el === document.activeElement));
      await page.goto(origin + "/pallas/media?panel=draw-archive", { waitUntil: "domcontentloaded" });
      await page.locator(".media-archive__item").waitFor();
      const form = page.locator("#media-archive-filters");
      const toggle = page.getByRole("button", { name: "展开筛选条件", exact: true });
      assert.equal(await form.isVisible(), width === 1440, "mobile filters collapse by default, desktop stays open");
      if (width !== 1440) {
        await toggle.click(); await form.waitFor();
        await page.getByLabel("群号").fill("20002");
        await form.getByRole("button", { name: "筛选", exact: true }).click();
        await page.getByRole("button", { name: "展开筛选条件 (1)" }).waitFor();
        await form.waitFor({ state: "hidden" });
        for (let i = 0; i < 40 && !filterRequests.includes("20002"); i++) await page.waitForTimeout(50);
        assert.ok(filterRequests.includes("20002"));
        await page.getByRole("button", { name: "展开筛选条件 (1)" }).click();
        await form.getByRole("button", { name: "清除筛选" }).click();
        await page.getByRole("button", { name: "收起筛选条件" }).click();
      }
      if (process.env.UI_TEST_MEDIA_SHOTS && width !== 320) await page.screenshot({ path: path.join(process.env.UI_TEST_MEDIA_SHOTS, `archive-${theme}-${width}.png`) });
      await page.goto(origin + "/pallas/media?panel=draw", { waitUntil: "domcontentloaded" });
      await page.locator(".provider-gateway-fields--with-currency").waitFor();
      await page.getByRole("button", { name: "刷新", exact: true }).waitFor();
      const buttons = await page.locator(".page-masthead__actions").evaluate(el => [...el.children].map(child => child.getBoundingClientRect().top));
      assert.ok(buttons.every(top => Math.abs(top - buttons[0]) <= 1), "media toolbar actions stay in one row");
      if (process.env.UI_TEST_MEDIA_SHOTS && width !== 320) await page.screenshot({ path: path.join(process.env.UI_TEST_MEDIA_SHOTS, `draw-${theme}-${width}.png`) });
      console.log(`media polish ${theme} ${width}px: columns, shared search, archive filters and toolbar`);
    }
  } finally { await page.unroute(routeMatch); }
}

async function checkRepeaterMasthead(page, theme) {
  for (const [width, height] of [[320, 700], [390, 844], [560, 844], [768, 844], [844, 390], [1024, 768], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto(origin + "/pallas/repeater", { waitUntil: "domcontentloaded" });
    const header = page.locator(".repeater-masthead");
    const scope = page.locator(".repeater-masthead__scope");
    const bot = scope.getByRole("combobox", { name: "Bot 账号" });
    const group = scope.getByRole("combobox", { name: "群聊" });
    const records = header.getByRole("link", { name: "复读记录" });
    const refresh = header.getByRole("button", { name: "刷新", exact: true });
    await bot.waitFor();
    await group.waitFor();
    await records.waitFor();
    await refresh.waitFor();
    await page.evaluate(() => document.fonts.ready);
    const bounds = await header.evaluate(el => {
      const rect = selector => {
        const b = document.querySelector(selector).getBoundingClientRect();
        return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, width: b.width, center: (b.top + b.bottom) / 2 };
      };
      return { header: rect(".repeater-masthead h1"), tabs: rect('.management-tabs [role="tablist"]'), link: rect(".repeater-masthead__operations a"), refresh: rect(".repeater-masthead__refresh"),
        bot: rect('.repeater-masthead__scope [role="combobox"]:first-of-type'),
        group: rect('.repeater-masthead__scope > :nth-child(2) [role="combobox"]'),
        botChevron: rect('.repeater-masthead__scope > :first-child [data-disclosure-icon]'),
        groupChevron: rect('.repeater-masthead__scope > :nth-child(2) [data-disclosure-icon]'),
        overflow: document.documentElement.scrollWidth - innerWidth };
    });
    assert.ok(bounds.overflow <= 1 && [bounds.bot, bounds.group, bounds.link, bounds.refresh].every(b => b.left >= 0 && b.right <= width + 1), "repeater header overflow " + JSON.stringify(bounds));
    if (width < 768) {
      assert.ok(Math.abs(bounds.header.center - bounds.refresh.center) <= 2 && Math.abs(bounds.link.center - bounds.refresh.center) <= 2, "title and operations share a row " + JSON.stringify(bounds));
      assert.ok(Math.abs(bounds.bot.width - bounds.group.width) <= 1 && Math.abs(bounds.bot.top - bounds.group.top) <= 1 && bounds.bot.top >= bounds.tabs.bottom && bounds.tabs.top >= bounds.link.bottom && bounds.bot.right <= bounds.group.left, "equal second-row scope selectors " + JSON.stringify(bounds));
      assert.ok(Math.abs((bounds.bot.right - bounds.botChevron.right) - (bounds.group.right - bounds.groupChevron.right)) <= 2, "both selector chevrons align to right edge");
      assert.equal(await records.innerText(), "记录");
      assert.equal(await refresh.locator(".btn-refresh-action__text").isVisible(), false);
    } else if (width >= 1280) {
      assert.ok(Math.abs(bounds.header.center - bounds.bot.center) <= 3 && Math.abs(bounds.bot.center - bounds.group.center) <= 2 && bounds.group.right <= bounds.link.left, "desktop inline scope and actions " + JSON.stringify(bounds));
      assert.equal(await records.innerText(), "复读记录");
      assert.equal(await refresh.locator(".btn-refresh-action__text").isVisible(), true);
    }
    if (process.env.UI_TEST_REPEATER_HEADER_SHOTS && width === 390) {
      await page.screenshot({ path: path.join(process.env.UI_TEST_REPEATER_HEADER_SHOTS, `repeater-header-${theme}-390.png`) });
    }
    await page.getByRole("tab", { name: "复读配置" }).click();
    await records.waitFor({ state: "hidden" });
    await scope.waitFor({ state: "hidden" });
    await page.getByRole("tab", { name: "概览" }).click();
    await records.waitFor();
    console.log(`repeater header ${theme} ${width}×${height}: responsive scope, actions and tabs`);
  }
}

async function checkTaskRecordControls(page, theme) {
  const metricsRoute = url => url.origin === origin && url.pathname === "/pallas/api/repeater-metrics";
  await page.route(metricsRoute, route => route.fulfill({ json: { ok: true, data: { ...fixtures["/repeater-metrics"], recent: repeaterArchiveRows.map((row, i) => ({ ...row, at: now - 12 - i * 10, trigger_preview: { ...row.trigger_preview, remaining_ms: 90000 } })) } } }));
  try {
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: width >= 768 ? 900 : 844 });
    let rowHeight;
    for (const [tab, switchLabel, summaryName] of [
      ["media", "记录任务正文", /媒体任务统计/],
      ["turns", "记录任务正文", /聊天回合统计/],
      ["repeater", "记录复读正文", /复读记录统计/],
    ]) {
      await page.goto(origin + "/pallas/tasks?tab=" + tab, { waitUntil: "domcontentloaded" });
      const row = page.locator("[data-task-record-controls]");
      await row.getByRole(tab === "repeater" ? "combobox" : "checkbox", { name: switchLabel }).waitFor();
      await page.getByRole("region", { name: summaryName }).waitFor();
      const refresh = row.getByRole("button", { name: "刷新", exact: true });
      await refresh.waitFor();
      assert.equal(await page.locator('[data-ui-zone="tasks"]').getByRole("button", { name: "刷新", exact: true }).count(), 1);
      const geometry = await row.evaluate(el => {
        const input = el.querySelector('input[type="checkbox"], button[role="combobox"]');
        const button = el.querySelector('button[aria-label="刷新"]');
        const b = button.getBoundingClientRect();
        // Switch input is visually hidden; measure its actual label.
        const visibleSwitch = (input.closest("label") || input).getBoundingClientRect();
        return { sameRow: Math.abs((visibleSwitch.top + visibleSwitch.bottom) / 2 - (b.top + b.bottom) / 2) <= 2,
          fits: el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1 };
      });
      const masthead = await page.locator(".ai-runtime-masthead").evaluate(el => [...el.querySelectorAll('button[role="combobox"]')].every(button => button.getBoundingClientRect().right <= el.getBoundingClientRect().right + 1));
      assert.ok(masthead, `task masthead selectors fit ${tab} ${width}px`);
      const height = (await row.locator("..").boundingBox()).height;
      if (tab === "media") rowHeight = height;
      else if (width === 390) assert.ok(Math.abs(height - rowHeight) <= 2, `task record control cards should align: ${tab} ${width}px ${height} vs ${rowHeight}`);
      assert.ok(geometry.sameRow && geometry.fits, `task body controls ${tab} ${width}px ${JSON.stringify(geometry)}`);
      await refresh.click();
      await page.waitForFunction(() => !document.querySelector('[data-task-record-controls] button[aria-label="刷新"]')?.disabled);
      if (process.env.UI_TEST_TASK_RECORDS_SHOTS && width === 390) await page.screenshot({ path: path.join(process.env.UI_TEST_TASK_RECORDS_SHOTS, `${tab}-${theme}-${width}.png`) });
      if (tab === "repeater") {
        assert.match(await row.getByRole("combobox", { name: "记录复读正文" }).innerText(), /归档 24 小时/);
        const query = page.getByRole("searchbox", { name: "消息 ID 或关键词" });
        const resultFilter = page.getByRole("combobox", { name: "筛选复读结果" });
        assert.ok((await resultFilter.boundingBox()).y > (await query.boundingBox()).y, "result filter follows search");
        assert.equal(await page.getByRole("button", { name: "查询", exact: true }).count(), 0);
        await query.fill("归档关键词");
        await page.getByRole("list", { name: "归档记录" }).waitFor();
        await query.fill("");
        await query.pressSequentially("归档关键词");
        assert.equal(await query.inputValue(), "归档关键词", "search focus survives return to real-time");
      }
      console.log(`task controls ${theme} ${tab} ${width}px: one refresh, same row, no overflow`);
    }
  }
  } finally { await page.unroute(metricsRoute); }
}


async function checkSaveAndUndo(page, theme) {
  const archive = { id: "undo-image", created_at: now, bot_id: "10001", group_id: "20002", user_id: "30003", size: 100 };
  const filename = "undo-test-long-file-name-2027.txt";
  let rowVisible = true;
  let fileVisible = true;
  let supportsRestore = true;
  let config = structuredClone(pluginConfig);
  const matches = url => url.origin === origin && (
    url.pathname.startsWith("/pallas/api/draw-archive") ||
    url.pathname.startsWith("/pallas/api/files/") ||
    url.pathname === "/pallas/api/plugins/" + pluginName + "/config"
  );
  await page.route(matches, async route => {
    const method = route.request().method();
    const key = new URL(route.request().url()).pathname.slice("/pallas/api".length);
    const ok = data => route.fulfill({ json: { ok: true, data } });
    if (key.endsWith("/restore") && method === "OPTIONS") {
      return route.fulfill({ status: 405, headers: { allow: supportsRestore ? "POST" : "GET" }, json: { detail: "Method Not Allowed" } });
    }
    if (key === "/draw-archive") return ok({ items: rowVisible ? [archive] : [], total: Number(rowVisible), total_bytes: rowVisible ? 100 : 0 });
    if (key.endsWith("/image")) return route.fulfill({ body: await readFile(path.join(dist, "assets/brand-avatar.png")), contentType: "image/png" });
    if (key === "/draw-archive/delete" && method === "POST") { rowVisible = false; return ok({ removed: 1 }); }
    if (key === "/draw-archive/restore" && method === "POST") { assert.ok(supportsRestore); rowVisible = true; return ok({ restored: 1 }); }
    if (key === "/files/list") return ok({ path: "", entries: fileVisible ? [{ name: filename, is_dir: false, is_image: false, size: 100, mtime: now }] : [] });
    if (key === "/files/delete" && method === "POST") { fileVisible = false; return ok({ path: filename, ...(supportsRestore ? { trash_id: "undo-file" } : {}) }); }
    if (key === "/files/restore" && method === "POST") { assert.ok(supportsRestore); fileVisible = true; return ok({ path: filename }); }
    if (key === "/plugins/" + pluginName + "/config") {
      if (method === "PUT") {
        const values = route.request().postDataJSON();
        await new Promise(resolve => setTimeout(resolve, 180));
        config.fields = config.fields.map(field => Object.hasOwn(values, field.name) ? { ...field, current: values[field.name] } : field);
      }
      return ok(config);
    }
    return route.fulfill({ status: 404, json: { detail: "Not Found" } });
  });
  try {
    for (const width of [320, 390, 1440]) {
      supportsRestore = true;
      rowVisible = true;
      fileVisible = true;
      config = structuredClone(pluginConfig);
      await page.setViewportSize({ width, height: 844 });
      await page.goto(origin + "/pallas/plugins", { waitUntil: "domcontentloaded" });
      await page.getByRole("heading", { name: "模拟插件配置", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "模拟插件配置" });
      const priority = dialog.getByRole("spinbutton", { name: "指令优先级" });
      await priority.fill("6");
      const save = dialog.locator("[data-save-state]");
      await dialog.getByRole("button", { name: "保存", exact: true }).waitFor();
      const idleWidth = (await save.boundingBox()).width;
      await save.click();
      await dialog.locator('[data-save-state="saving"]').waitFor();
      const busyWidth = (await save.boundingBox()).width;
      await dialog.locator('[data-save-state="success"]').waitFor();
      const successWidth = (await save.boundingBox()).width;
      assert.ok(Math.abs(idleWidth - busyWidth) <= 1 && Math.abs(idleWidth - successWidth) <= 1, "save width changes between states");
      assert.ok(await save.isDisabled(), "successful save is disabled while clean");
      await page.goto(origin + "/pallas/media?panel=draw-archive", { waitUntil: "domcontentloaded" });
      await page.getByRole("button", { name: "删除图片", exact: true }).click();
      const confirm = page.getByRole("alertdialog");
      await confirm.getByRole("button", { name: "移入回收区" }).click();
      const toast = page.locator(".console-toast").filter({ hasText: "已移入回收区 1 张图片" });
      const undo = toast.getByRole("button", { name: "撤销" });
      await undo.waitFor();
      assert.ok(await toast.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "action toast overflows");
      assert.ok((await undo.boundingBox()).width >= 40, "undo target too small");
      await undo.click();
      await page.locator(".media-archive__item").waitFor();
      await page.locator(".console-toast").filter({ hasText: "已恢复 1 张图片" }).waitFor();

      await page.goto(origin + "/pallas/files", { waitUntil: "domcontentloaded" });
      await page.locator(".file-manager__item").filter({ hasText: filename }).getByTitle("删除", { exact: true }).click();
      await page.getByRole("alertdialog").getByRole("button", { name: "移入回收区" }).click();
      const fileToast = page.locator(".console-toast").filter({ hasText: "已移入回收区 " + filename });
      await fileToast.getByRole("button", { name: "撤销" }).click();
      await page.getByRole("button", { name: filename }).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "file page overflows");
      if (width === 320) {
        supportsRestore = false;
        await page.getByTitle("删除", { exact: true }).click();
        await page.getByRole("alertdialog").getByText("请确认路径无误；旧版 Bot 会永久删除").waitFor();
        await page.getByRole("alertdialog").getByRole("button", { name: "确认删除" }).click();
        const oldToast = page.locator(".console-toast").filter({ hasText: "已删除 " + filename });
        await oldToast.waitFor();
        assert.equal(await oldToast.getByRole("button", { name: "撤销" }).count(), 0);
      }
      console.log("save/undo " + theme + " " + width + "px: stable save, archive/file restore, no horizontal overflow");
    }
  } finally {
    await page.unroute(matches);
  }
}


async function checkDataPacks(page, theme) {
  const fixturePack = (id, label, source, extra = {}) => ({
    id, label, source, installed: true, enabled: true, auto_update: true,
    interval_hours: 24, version: "b54da7c9", size_bytes: 42 * mib,
    running: false, last_check: now - 3600, last_success: now - 3600, error: "", ...extra,
  });
  const initial = [
    fixturePack("arknights_operators", "明日方舟干员、六星与敌人", "ArknightsGameData · 知识库、MCP、决斗、画画", {size_bytes: 18 * mib}),
    fixturePack("prts", "PRTS 语料", "PRTS · 按知识库配置同步，含可选终末地语料", {version: "2026-12-30", size_bytes: 176 * mib, running: true}),
    fixturePack("duel_avatars", "决斗头像", "ArknightsGameResource · 补齐缺失的六星头像", {size_bytes: 28 * mib, last_check: now - 1800, last_success: now - 7200, error: "更新失败（网络异常），请检查数据源"}),
    fixturePack("endfield", "终末地角色目录", "AKEDatabase · 画画", {version: "1.4.0", size_bytes: 512 * 1024}),
    fixturePack("draw_portraits", "画画立绘索引", "ArknightsGameResource、AKEDatabase · 启用后按角色下载立绘", {installed: false, enabled: false, auto_update: false, version: "", size_bytes: 0, last_check: 0, last_success: 0}),
  ];
  let rows = structuredClone(initial);
  let failRead = false;
  const matches = url => url.origin === origin && url.pathname.startsWith("/pallas/api/data-packs");
  await page.route(matches, async route => {
    const req = route.request();
    const key = new URL(req.url()).pathname;
    if (key.endsWith("/config") && req.method() === "POST") {
      const cfg = req.postDataJSON();
      if (cfg.id) rows = rows.map(row => row.id === cfg.id ? {...row, ...cfg} : row);
      await new Promise(resolve => setTimeout(resolve, 200));
      return route.fulfill({json: {ok: true}});
    }
    if (key.endsWith("/update") && req.method() === "POST") return route.fulfill({json: {ok: true}});
    if (failRead) return route.fulfill({status: 503, json: {detail: "模拟回读失败"}});
    return route.fulfill({json: {ok: true, data: {auto_update: true, packs: rows}}});
  });
  try {
    for (const [width,height] of [[320,844],[390,844],[768,900],[1024,900],[1280,720],[1440,900]]) {
      rows = structuredClone(initial);
      await page.setViewportSize({width,height});
      await page.goto(origin + "/pallas/data-packs", {waitUntil: "domcontentloaded"});
      await page.getByRole("heading", {name: "数据包管理", exact: true}).waitFor();
      await page.getByRole("heading", {name: "画画立绘索引", exact: true}).waitFor({state:"attached"});
      const fits = await page.evaluate(() => {
        const body = document.querySelector(".page-viewport__body");
        return document.documentElement.scrollWidth <= innerWidth + 1 && body.scrollWidth <= body.clientWidth + 1;
      });
      assert.ok(fits, "data pack page overflow at " + width);
      if (process.env.UI_TEST_DATA_PACKS_SCREENSHOT_DIR && theme === "light" && [390,1440].includes(width)) {
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(250);
        await page.screenshot({path: path.join(process.env.UI_TEST_DATA_PACKS_SCREENSHOT_DIR, "数据包管理-模拟-" + width + ".png")});
      }
      const hours = page.getByRole("spinbutton", {name: "明日方舟干员、六星与敌人更新间隔（小时）"});
      await hours.fill("48");
      const btn = page.locator('[data-save-state]').first();
      const widthBefore = (await btn.boundingBox()).width;
      await btn.click();
      await page.locator('[data-save-state="saving"]').first().waitFor();
      assert.ok(Math.abs((await btn.boundingBox()).width - widthBefore) <= 1);
      await page.locator('[data-save-state="success"]').first().waitFor();
      assert.ok(Math.abs((await btn.boundingBox()).width - widthBefore) <= 1);
      assert.equal(await hours.inputValue(), "48");
      assert.equal(await page.getByText("未保存", {exact:true}).count(), 0);
      if (width === 390) {
        await hours.fill("36");
        failRead = true;
        await btn.click();
        // Browser retry is bounded; the error remains beside the edited pack.
        await page.getByText(/暂无法确认设置是否生效/).waitFor({timeout:20000});
        assert.equal(await hours.inputValue(), "36");
        failRead = false;
      }
      console.log("data packs " + theme + " " + width + "px: controls, stable save feedback, no overflow");
    }
  } finally {
    await page.unroute(matches);
  }
}

async function checkDrawTaskDetail(page, theme) {
  const fakeThumbs = ["data:image/webp;base64,UklGRhgCAABXRUJQVlA4IAwCAABwDgCdASpIAEgAPq1MoEumJCMhp7K8oMAViWUAzD2ZuBR9A7K0wJWGOg/2/iOe9/sB7F6HJQEGramJYkWwdbrIn2lnxOw4eBCp95njDMjTvVSLaROnji/o3Egrsp/VcHhmqT3wAZ1tSC7SgA9q6Rz48k3Q0iJ9lTWLhhYAAP71QD4JpsI00Fc65NsXHdYlSLw2pUWRUGRvPOea+a0ZHdx1L1z2aZw90BgHcIL25G/UFTanG6FIjUCiC0052991k39MZa7A+mVniGvsopHJX2/Vt7QrtFtLn81TE+IepQhnGGchzgv3sXl+N667y3tiElk+ywTTlnUUNiedMb52woZWIIARWjT+L95NHK027iOT9n34iRfk08JfqbogyYCxRouX49wlj8BuZ8+P9i+fzV9t+yovLrlb+rvMf6AIFQM/Rsjbt8vhs8BlyW5s+nFRImI8ChMOnJCXVC+xM2G2TagdybzrZ+unlhuSHvGdLEn9h71DDr8enz7tnpzVXX/bDtWV/sgb2rOZD6KQgTTLMQ09HcXBCq/ih+fehOET3yOis3Ncx8fGS7Av1goJDOLNjMjp8E7mPoc9lmIskbhrKrgJYTGyHkRWeMzgeq6k1F0CAdTvGmkLVYw0Atq8Ll09DF+WGTFrIR0Uea6f0IH7LM0kvVpFeHnu+iby9PHIVkW/yKmgjSo4cWyEvVwAAA==", "data:image/webp;base64,UklGRgACAABXRUJQVlA4IPQBAADQDQCdASpIAEgAPq1OoEumJCMhp7K8oMAViWUA0pF7eBN9A7AgwJUEND8SL3z9iPYdPlwlIe3KVXK2PwKTvMIP3hy8X57vpZUUxaizhlQaxKRHj/GYdGW9VAE8t+d7lwlszAK7rSlkSWSm1B2o+AemT7KmsFzGAAD+9id+5P1YL2O2n8l9kvZJMZdEazRsSo9/WhOJ0RYBZQaGafZYzDmQIEnrYXp4QmNMi3DPGjkU+j1v/SUem6Lm/LyPqnjF6mmatsfsoKg622WdnoaInuXp/NXPANblxfexeVJsvx2tDo/fxpNp8qipE2uf+9OpVxAT/PJH+s5JklR4lZW8dNN7OqttiX/PpXpwxP6Pxq7IuobTuX7hpu3UZ4nTvOHE/ZVKiafDWUqW1NKd+oanYYd7/6OxAieKYBCwp6qs/Xm+BZ9Aeucbp3zH6JE61N15bRl5SSnIw22Ne2rNIDZYaSBZCuvVEgPAiBYFLnd5FpRe9No1DIUu01FSV33+LqJqfh4Jxlk6rjN1U3HUykSGNFY2x3jkdAZzyOiL+5jtbsoaZI97H3zAeBlLQl0/NZzNWWIBxE0hgzIiAXfSRfHGQetPoBs1B1L/s9xM7vuu/1fM5DlE9WvWp3ogU73q16XLi5Bgvv1n8n3QriZsKNUObIkh0nwAAA==", "data:image/webp;base64,UklGRkACAABXRUJQVlA4IDQCAABwDgCdASpIAEgAPq1QoEwmJKMiJ7K8MMAViUAZIH1KIdavqS2z3PbngDKiYAaQJlLnVfXX+25w/RDsrZ9eN8k6RIRb+FmB3aqndxH+61vVGpWPf4yfEwYhIjba+qoAmp296+2BrtfwagXVUuDAtY7V7ZoZUfn0Nml4z4YAAP72Vd+qUxsu7WRI/FXLQXYCoSg/N4bBi+/x1sXGa63EQHK5O0U5EPMmzC48O2jajKgLX5nFx5GT4hnB/lL3+2STD2z/vxJMdRqwtfIkgucyJUu1qA4uRf4yamBMNMJpEgufWVzdbdxJXCgon3ZjPyLQy6ADTCQJa7zy9eUUNP4NfbFra3M6aiu9oj1Mg/taLVdxMp6P3V6DCyCmQQ3u+d7zDfj+ig9YHwTuWNKeFdbPBQluRKW/WK+FjcGly5Nc8lstyBves3Ta2BaXxrdMBkQnKivY5/f9YtsfAmAei9wYrI08pTQ5AoxXeY+5TtYkSgiitVcMqIc1voeIUuvjFUlgXGfCVeHbXrjx/lPyVMcj9tCO5xLwOgUmlyiXX8xLjvo2FuUVtKp/jlw0jj0kT0D2N85uIzIrbWhNjffcbdKTrhjXtVrsuj4BilA3CZjnQWdInAC/YxI7zMOEccF5R4i6SuRVXUPAs0PT+DYCMyUe0DQcnXHPWSN8DADftJups72J5aSie+iiN7IfMn/StgQvMWvvco+7yD2DfGJ0ReAeWn+pwWzxc6QwI/7JBMwtAmlQUkKgAAA=", "data:image/webp;base64,UklGRjICAABXRUJQVlA4ICYCAACQDgCdASpIAEgAPq1QoEwmJKMiJ7K8MMAViUAZrvrJky3eFMvE3fQOyXMCVZ9kdEB7APJmO5ftgxuUqxNTYFLvNXZUb0LtKtk0BE5ld9UZ2qto1KgUMf4s+mwqLfqFkvHcwgZ0vj/f2h68uxeWLfeECaR+/d0/Q2ztrFr8AAD+9lXeQ44La805xwBSylY5XRkTJBG3WuOnwxy8sDeh/dJ/37k5gJ/5POXlFmcIBy5m5UCE51TEAMjg8vsl2xW4J46w+e+FLSd4CJoRUBjxpmEnzBClJYJJpl4/78RUxmJRuP7qiDtJjBMnmESDSim2Xn2O+jng8Jh9PuJxRVxKzJ+vU98udoLMcBUG/8zBp7X4dmPw/lw/2fLFjRFn/7+1ik9GMachCrCs/HC0xFc4NbPKyMrsgqajktc2qWUeAluag5IrbI/yl7mh1jbwCHYcRU16E9iJ/2VoN8PiM0HhHlGRApkKVNwP90Vg7d1nvu0ByfwjZGDAKCORXVwKELvkPMnWRAi2GhWoajFmywpPgLEYBnos4FT11cgBo0retCSpAo6JP/qE3Q+a86wtemz38D8q/Rf1EuvDp3gczuTAurVpkNvwAL82/TsFIRPjCyULAfbFCMiC4ZWvLBkq3EQalHLFdUbnHcD9MZiyDkytQcYsk0YTmtUm3K9Bf1s256B8SkghX/wabwpyBM59E2zx6HYEDhcfZtIpViMmamg+Lk1tZwaAAAAA"];
  const names = ["帕拉斯", "庄方宜", "黍", "阿米娅"];
  const references = names.map((name, index) => ({ name, thumbnail: fakeThumbs[index] }));
  const row = {
    ...failedDraw,
    stages: [
      { event: "submitted", at: now - 24 },
      { event: "stage", detail: "draw_references", status: "started", at: now - 24 },
      { event: "stage", detail: "draw_references", status: "completed", at: now - 20 },
      { event: "stage", detail: "draw_edit", status: "started", attempt: 1, at: now - 20 },
      { event: "stage", detail: "draw_edit", status: "failed", attempt: 1, at: now - 7 },
      { event: "stage", detail: "draw_edit", status: "started", attempt: 2, at: now - 6 },
      { event: "stage", detail: "draw_edit", status: "failed", attempt: 2, at: now - 1 },
      { event: "failed", at: now },
    ],
  };
  let current = row;
  let generated = false;
  const extraFailureRetention = (168 - 48) * 3600;
  let expiresAt = Math.floor(Date.now() / 1000) + extraFailureRetention + 3600;
  const routeMatcher = url => url.origin === origin && (url.pathname.startsWith("/pallas/api/llm/media-tasks") || url.pathname === "/pallas/api/llm/task-body-setting");
  async function routeFixture(route) {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/task-body-setting")) return route.fulfill({json:{ok:true,data:{enabled:true,retention_hours:48,failed_draw_hours:168,max_records:20000}}});
    if (path.endsWith("/draw-image")) return route.fulfill({body:await readFile(pathJoinBrand),contentType:"image/png"});
    if (path.endsWith("/media-tasks")) return route.fulfill({json:{ok:true,data:{
      scope:{bot_id:null,group_id:null},state:"all",counts:{all:1,active:0,succeeded:Number(generated),failed:Number(!generated),timeout:0,interrupted:0,cancelled:0},
      items:[current],total:1,count:1,offset:0,limit:20,
    }}});
    return route.fulfill({json:{ok:true,data:{...current,generated_image:generated,body:{input_text:"模拟需求：白色山茶花",output_text:generated?"图片已送达":null,expires_at:expiresAt,references}}}});
  }
  const pathJoinBrand = path.join(dist, "assets/brand-avatar.png");
  const go = target => target.goto(origin+"/pallas/ai/tasks?tab=media&request=fixture-failed-draw",{waitUntil:"domcontentloaded"});
  const ready = async target => {
    const thumb=target.getByRole("button",{name:"放大参考图缩略图 · 帕拉斯"});
    await thumb.waitFor();
    await target.waitForFunction(() => !document.querySelector('[aria-label="放大参考图缩略图 · 帕拉斯"]')?.disabled);
    return thumb;
  };
  await page.route(routeMatcher, routeFixture);
  try {
    for (const width of [320,390,1440]) {
      generated=false;
      current=row;
      expiresAt=Math.floor(Date.now()/1000)+extraFailureRetention+3600;
      await page.setViewportSize({width,height:width===1440?900:844});
      await go(page);
      const detail=page.getByRole("region",{name:"任务详情"});
      const refs=detail.getByRole("region",{name:"角色参考图"});
      const thumb=await ready(page);
      const history=detail.getByRole("region",{name:"任务阶段"});
      assert.equal(await history.getByRole("listitem").count(),5);
      assert.equal(await history.getByText("参考图编辑",{exact:true}).count(),2);
      assert.equal(await history.getByText("已开始",{exact:true}).count(),0);
      assert.equal(await history.getByText("第 1 次",{exact:true}).count(),1);
      assert.equal(await history.getByText("第 2 次",{exact:true}).count(),1);
      assert.equal(await history.getByText("耗时 4.0 秒",{exact:true}).count(),1);
      const diagnosis=detail.getByText("上游内容审核未通过",{exact:true});
      assert.ok(await diagnosis.evaluate(el=>Boolean(el.compareDocumentPosition(document.querySelector('[aria-label="角色参考图"]'))&Node.DOCUMENT_POSITION_FOLLOWING)));
      const geometry=await refs.evaluate(el=>({
        height:el.clientHeight, width:el.clientWidth,overflow:el.scrollWidth-el.clientWidth,
        sizes:[...el.querySelectorAll("figure button")].map(btn=>({w:btn.clientWidth,h:btn.clientHeight})),
      }));
      assert.equal(geometry.sizes.length,4);
      assert.ok(geometry.sizes.every(size=>size.w<=68&&Math.abs(size.w-size.h)<=1), "thumbnail geometry " + JSON.stringify(geometry));
      assert.ok(geometry.height<=(width===320?260:155)&&geometry.overflow<=1,"reference grid too tall "+JSON.stringify(geometry));
      const stageGeometry=await history.evaluate(el=>({height:el.clientHeight,overflow:el.scrollWidth-el.clientWidth}));
      assert.ok(stageGeometry.height<=(width===320?365:330)&&stageGeometry.overflow<=1,"timeline too tall "+JSON.stringify(stageGeometry));
      await thumb.focus();
      await page.keyboard.press("Enter");
      const dialog=page.getByRole("dialog",{name:"参考图缩略图 · 帕拉斯"});
      await dialog.waitFor();
      assert.equal(await dialog.getByAltText("参考图 1 · 帕拉斯").getAttribute("src"),fakeThumbs[0]);
      assert.equal(await dialog.getByRole("link").count(),0);
      const close=dialog.getByRole("button",{name:"关闭"});
      await close.focus();
      await page.keyboard.press("Escape");
      await dialog.waitFor({state:"hidden"});
      await page.waitForFunction(()=>document.activeElement?.getAttribute("aria-label")==="放大参考图缩略图 · 帕拉斯");
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"draw detail overflow");
      if (process.env.UI_TEST_DRAW_SCREENSHOT_DIR && theme==="light" && width!==320) {
        await page.evaluate(()=>document.fonts.ready);
        await refs.scrollIntoViewIfNeeded();
        await page.screenshot({path:path.join(process.env.UI_TEST_DRAW_SCREENSHOT_DIR,`画画详情-参考图-模拟-${width}.png`)});
        await history.scrollIntoViewIfNeeded();
        await page.screenshot({path:path.join(process.env.UI_TEST_DRAW_SCREENSHOT_DIR,`画画详情-时间线-模拟-${width}.png`)});
      }
      generated=true;
      expiresAt=Math.floor(Date.now()/1000)+3600;
      current={...row,state:"succeeded",failure_class:null,duration_ms:24000,stages:[{event:"submitted",at:now-24},{event:"succeeded",at:now}]};
      await go(page);
      await ready(page);
      const result=page.getByRole("region",{name:"绘图结果"});
      await result.waitFor();
      assert.ok(await result.evaluate(el=>Boolean(el.compareDocumentPosition(document.querySelector('[aria-label="角色参考图"]'))&Node.DOCUMENT_POSITION_FOLLOWING)));
      console.log("draw task "+theme+" "+width+"px: refs "+geometry.height+"px, timeline "+stageGeometry.height+"px, keyboard preview, result priority, no overflow");
    }
    // A real open dialog must disappear on the actual expiry timer.
    generated=false;
    current=row;
    expiresAt=Math.floor(Date.now()/1000)+extraFailureRetention+45;
    const expiryPage=await page.context().newPage();
    try {
      await expiryPage.route(routeMatcher,routeFixture);
      await expiryPage.setViewportSize({width:390,height:844});
      await expiryPage.clock.install();
      await go(expiryPage);
      await (await ready(expiryPage)).click();
      await expiryPage.getByRole("dialog",{name:"参考图缩略图 · 帕拉斯"}).waitFor();
      await expiryPage.clock.fastForward(46000);
      await expiryPage.getByRole("dialog",{name:"参考图缩略图 · 帕拉斯"}).waitFor({state:"hidden"});
      assert.equal(await expiryPage.getByAltText("参考图 1 · 帕拉斯").count(),0);
      await expiryPage.getByText("角色参考图缩略图已过期").waitFor();
      await expiryPage.getByText("模拟需求：白色山茶花",{exact:true}).waitFor();
      assert.equal(await expiryPage.getByText("已超过正文保留时间，任务时间线仍可查看").count(),0);
      console.log("draw task "+theme+": preview deadline removed open dialog while failed draw text remains");
    } finally {
      await expiryPage.close();
    }
  } finally {
    await page.unroute(routeMatcher);
  }
}

const layouts = [["light", "solid"], ["dark", "glass"]];
const selectedTheme = process.env.UI_TEST_THEME;
const testLayouts = layouts.filter(([theme]) => selectedTheme === undefined || theme === selectedTheme);
assert.ok(testLayouts.length, `Unknown UI_TEST_THEME: ${selectedTheme}`);

const browser = await chromium.launch({
  ...(process.env.UI_TEST_CHROMIUM_PATH ? { executablePath: process.env.UI_TEST_CHROMIUM_PATH } : {}),
  headless: true,
});
try {
  for (const [theme, surfaceStyle] of testLayouts) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: theme, reducedMotion: "reduce" });
    try {
      await context.addInitScript(prefs => {
        if (!localStorage.getItem("pallas_console_prefs_v1")) {
          localStorage.setItem("pallas_console_prefs_v1", JSON.stringify(prefs));
        }
        // Observe the first mounted shell before effects or preferences requests.
        new MutationObserver((_, observer) => {
          const shell = document.querySelector(".shell");
          if (shell) {
            window.__firstSidebarCollapsed = shell.classList.contains("shell--sidebar-collapsed");
            observer.disconnect();
          }
        }).observe(document, { childList: true, subtree: true });
        window.EventSource = class { close() {} };
      }, { theme, surfaceStyle: process.env.UI_TEST_TASK_RECORDS_ONLY ? "liquid" : surfaceStyle, motionPreference: "off", sidebarLayout: "docked", sidebarCollapsed: false });
      let logCopyFixture;
      let setupRequired = false;
      let setupWrites = 0;
      let fontDownload = { status: "running", received: 217 * 1048576, percent: null };
      let fontInstallRequests = 0;
      let simulateMissingFont = true;
      let galleryRequests = 0;
      let probeResponse = { ok: false, elapsed_ms: 331, error: "GitHub 返回 HTTP 403" };
      let dbMode = "sqlite";
      let holdMediaRefresh = false;
      let mediaRefreshStarted = false;
      let releaseMediaRefresh;
      let directoryFixtureActive = false;
      const directoryRoot = "/srv/pallas/Pallas-Bot-AI";
      const directoryTarget = "/srv/pallas/new-runtime";
      let directoryStatus;
      const directoryWrites = [];
      const ollamaWrites = [];
      const ollamaProviders = ["ollama-a", "ollama-b"].map((id, index) => ({
        id, kind: "local", enabled: true, base_url: `http://127.0.0.1:${11434 + index}`, default_model: id + "-model",
        api_key_env: "", request_method: "ollama_chat", task_models: {}, models: [],
      }));
      await context.route("**/*", async route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        // Exercise Bot font installation even when the local build bundles MiSans.
        if (simulateMissingFont && url.pathname.startsWith("/pallas/fonts/misans/")) {
          return route.fulfill({ status: 404, body: "" });
        }
        if (url.pathname.startsWith("/pallas/api/")) {
          const key = url.pathname.slice("/pallas/api".length);
          if (key === "/community-gallery" || key.startsWith("/community-gallery/")) galleryRequests += 1;
          // Keep theme preferences local to this test; never send writes.
          if (key === "/auth/setup-status") return route.fulfill({ json: { ok: true, data: { requires_setup: setupRequired, default_password_active: setupRequired } } });
          if (key === "/security/console-login" && route.request().method() === "POST") {
            assert.equal(route.request().postDataJSON().new_password, "fixture-secure-key");
            setupWrites += 1;
            setupRequired = false;
            return route.fulfill({ json: { ok: true, data: { message: "已保存" } } });
          }
          if (key === "/preferences/ui") return route.fulfill({ status: 404, json: { detail: "fixture" } });
          if (key === "/preferences/misans") {
            if (route.request().method() === "POST") {
              assert.deepEqual(route.request().postDataJSON(), { accepted: true });
              fontInstallRequests++;
              fontDownload = { status: "running", received: 0, percent: null };
            }
            return route.fulfill({ json: fontDownload });
          }
          if (key === "/repeater-metrics/search" && route.request().method() === "POST") {
            const request = route.request().postDataJSON();
            return route.fulfill({ json: { ok: true, data: { archive_enabled: true,
              recent: request.keyword === "归档关键词" ? repeaterArchiveRows : [], has_more: false } } });
          }
          if (key === "/git-mirror/network/probe" && route.request().method() === "POST") {
            return route.fulfill({ json: { ok: true, data: probeResponse } });
          }
          if (key === "/group-configs/876543210" && route.request().method() === "PUT") {
            return route.fulfill({ json: { ok: true, data: { ...fixtures[key], ...route.request().postDataJSON() } } });
          }
          if (directoryFixtureActive) {
            const directoryFixtures = {
              "/ai-extension/install/status": directoryStatus,
              "/ai-extension/runtime/status": { ai_root: directoryStatus.ai_root, running: false, can_manage: true, layout: "custom", health: { ok: false } },
              "/ai-extension/config": { base_url: "http://127.0.0.1:9099", api_prefix: "/api", timeout_sec: 30 },
              "/ai-extension/install/jobs/latest": null,
              "/common-config/llm/media-assets/download/jobs/active": null,
              "/ai-extension/readiness": { mode: "local", capability_preparation_supported: true, capabilities: [], preflight: [] },
              "/ai-extension/redis": { source: "file", editable: true, revision: "one", connection_ok: true, consumers_ok: false, endpoint: { scheme: "redis", host: "127.0.0.1", port: 6379, db: 0 }, conflict_sources: [] },
            };
            if (key === "/ai-extension/directory") {
              const body = route.request().postDataJSON();
              if (body.action === "browse") return route.fulfill({ json: { ok: true, data: {
                current: body.path || "/srv/pallas", parent: "/srv", default_path: "/srv/pallas",
                entries: [{ name: "Pallas-Bot-AI", path: directoryRoot, kind: "dir" }, { name: "data", path: "/srv/pallas/data", kind: "dir" }],
              } } });
              if (body.action === "register") return route.fulfill({ json: { ok: true, data: { path: body.path, installed: false } } });
              directoryWrites.push(body);
              directoryStatus = { ...directoryStatus, ai_root: null, clone_target: body.path, is_managed: true, can_clone: true, can_bootstrap: false, can_update: false };
              return route.fulfill({ json: { ok: true, data: { path: body.path } } });
            }
            if (Object.hasOwn(directoryFixtures, key)) return route.fulfill({ json: { ok: true, data: directoryFixtures[key] } });
          }
          const ollamaId = url.searchParams.get("provider_id");
          if (key === "/common-config/llm/providers" && route.request().method() === "GET") {
            const data = fixtures[key];
            return route.fulfill({ json: { ok: true, data: { ...data, providers: [...data.providers, ...ollamaProviders] } } });
          }
          if (/^\/common-config\/llm\/providers\/ollama-[ab]\/models$/.test(key)) {
            const id = key.split("/").at(-2);
            return route.fulfill({ json: { ok: true, data: { ok: true, models: [id + "-model"] } } });
          }
          if (key.startsWith("/common-config/llm/model-admin") && ollamaId) {
            assert.ok(ollamaProviders.some(provider => provider.id === ollamaId));
            if (route.request().method() === "POST") ollamaWrites.push({ provider: ollamaId, key });
            return route.fulfill({ json: { ok: true, data: { provider_id: ollamaId, model: ollamaId + "-model", ai_reachable: true, num_gpu: ollamaId === "ollama-a" ? 2 : 8, num_gpu_supported: true } } });
          }
          if (key === "/common-config/llm/local-routing" && ollamaId) {
            if (route.request().method() === "PUT") {
              ollamaWrites.push({ provider: ollamaId, key });
              return route.fulfill({ json: { ok: true, data: { ...route.request().postDataJSON(), provider_id: ollamaId } } });
            }
            return route.fulfill({ json: { ok: true, data: { provider_id: ollamaId, llm_model: ollamaId + "-model" } } });
          }
          if (route.request().method() !== "GET") return route.abort();
          if (key === "/repeater-metrics/trace") {
            const row = repeaterArchiveRows.find(item => String(item.message_id) === url.searchParams.get("message_id"));
            const data = fixtures[key];
            if (row) return route.fulfill({ json: { ok: true, data: { ...data, timeline: row,
              message_preview: { ...data.message_preview, source: row.trigger_preview.text } } } });
          }
          if (key === "/llm/media-tasks" && holdMediaRefresh) {
            mediaRefreshStarted = true;
            await new Promise(resolve => { releaseMediaRefresh = resolve; });
          }
          if (key === "/db/table-rows" && url.searchParams.get("table") === "blacklist_audit") {
            const limit = Number(url.searchParams.get("limit") ?? 12);
            const offset = Number(url.searchParams.get("offset") ?? 0);
            const query = url.searchParams.get("q") ?? "";
            return route.fulfill({ json: { ok: true, data: { table: "blacklist_audit", rows: blacklistFixture.slice(offset, offset + limit), total: blacklistFixture.length, offset, limit, query } } });
          }
          if (key === "/db/backup/info") return route.fulfill({ json: { ok: true, data: {
            backend: "postgres", default_output_parent: "/backups", tool_name: "pg_dump",
            tool_available: true, restore_tool_name: "pg_restore", restore_tool_available: true,
            connection: { host: "localhost", port: 5432, database: "fixture" },
            mongo_scopes: [], postgres_formats: ["custom"],
          } } });
          if (key === "/db/backup/jobs/active") return route.fulfill({ json: { ok: true, data: null } });
          if (key === "/db/backup/runs") return route.fulfill({ json: { ok: true, data: { runs: [
            { name: "postgres_fixture", path: "/backups/postgres_fixture", backend: "postgres", size_bytes: mib, modified_at: "2026-12-27T12:00:00Z" },
          ] } } });
          if (key === "/db/overview") return route.fulfill({ json: { ok: true, data: dbModes[dbMode].overview } });
          if (key === "/db/health") return route.fulfill({ json: { ok: true, data: { status: "healthy", reason: "", backend: dbModes[dbMode].overview.backend } } });
          if (key === "/db/tables") return route.fulfill({ json: { ok: true, data: { tables: [{ name: "message", count: 123, browseable: false }] } } });
          if (key === "/db/storage") {
            const storage = dbModes[dbMode].storage;
            return route.fulfill(storage ? { json: { ok: true, data: storage } } : { status: 404, json: { detail: "Not Found" } });
          }
          const data = key === "/logs" && logCopyFixture ? logCopyFixture : (fixtures[key] ?? fallback);
          return route.fulfill({ json: key === "/health" ? data : { ok: true, data } });
        }
        const relative = decodeURIComponent(url.pathname.replace(/^\/pallas\//, ""));
        const file = route.request().resourceType() === "document" ? path.join(dist, "index.html") : path.resolve(dist, relative);
        if (!file.startsWith(dist)) return route.abort();
        try {
          return await route.fulfill({ body: await readFile(file), contentType: mime[path.extname(file)] ?? "application/octet-stream" });
        } catch {
          return route.fulfill({ status: 404, body: "" });
        }
      });

      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      if (process.env.UI_TEST_DRAW_DETAIL_ONLY) {
        await checkDrawTaskDetail(page, theme);
        assert.deepEqual(errors, []);
        continue;
      }
      if (process.env.UI_TEST_DATA_PACKS_ONLY) {
        await checkDataPacks(page, theme);
        assert.deepEqual(errors, []);
        continue;
      }
      if (process.env.UI_TEST_UNDO_ONLY) {
        await checkSaveAndUndo(page, theme);
        assert.deepEqual(errors, []);
        continue;
      }
      await checkRepeaterMasthead(page, theme);
      if (process.env.UI_TEST_REPEATER_HEADER_ONLY) {
        assert.deepEqual(errors, []);
        continue;
      }
      await checkTaskRecordControls(page, theme);
      if (process.env.UI_TEST_TASK_RECORDS_ONLY) {
        assert.deepEqual(errors, []);
        continue;
      }
      if (process.env.UI_TEST_MEDIA_ONLY) {
        await checkMediaPolish(page, theme);
        assert.deepEqual(errors, []);
        continue;
      }
      if (process.env.UI_TEST_VERSION_FEEDBACK_ONLY) {
        await checkVersionFeedback(page, theme);
        assert.deepEqual(errors, []);
        continue;
      }
      await checkSaveAndUndo(page, theme);
      await checkDataPacks(page, theme);
      await checkDrawTaskDetail(page, theme);
      await checkDefaultMobileDock(page, theme);
      await checkLiquidSurface(page, theme);
      if (process.env.UI_TEST_LIQUID_ONLY) {
        assert.deepEqual(errors, []);
        continue;
      }
      await checkVersionFeedback(page, theme);
      // Restart uses the real app route and lifecycle with deterministic, local API fixtures.
      // Keep all requests in this test context; do not contact a Bot.
      let restartHealth = { ...health, boot_id: "fixture-before" };
      let restartRequests = 0;
      const healthRoute = url => url.origin === origin && url.pathname === "/pallas/api/health";
      const restartRoute = url => url.origin === origin && url.pathname === "/pallas/api/system/restart";
      await page.route(healthRoute, route => route.fulfill({ json: restartHealth }));
      await page.route(restartRoute, route => {
        assert.equal(route.request().method(), "POST");
        restartRequests++;
        restartHealth = { ...health, boot_id: "fixture-before", restarting: true };
        return route.fulfill({ json: { ok: true, data: { message: "已提交重启指令" } } });
      });
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.goto(origin + "/pallas/", { waitUntil: "domcontentloaded" });
      await page.evaluate(() => {
        const prefs = JSON.parse(localStorage.getItem("pallas_console_prefs_v1") || "{}");
        localStorage.setItem("pallas_console_prefs_v1", JSON.stringify({ ...prefs, motionPreference: "standard" }));
      });
      for (const [width, height] of [[320, 700], [390, 844], [844, 390], [1440, 900]]) {
        restartHealth = { ...health, boot_id: "fixture-before" };
        await page.setViewportSize({ width, height });
        await page.goto(origin + "/pallas/", { waitUntil: "domcontentloaded" });
        await page.locator('html[data-motion="standard"]').waitFor({ state: "attached" });
        if (width < 768 || (width < 1024 && height < 540)) {
          await page.getByRole("button", { name: "打开菜单" }).click();
        }
        await page.getByRole("button", { name: "重启 Bot", exact: true }).filter({ visible: true }).click();
        const confirm = page.getByRole("alertdialog", { name: "重启 Bot" });
        await confirm.getByRole("button", { name: "确认重启" }).click();
        const progress = page.getByRole("dialog", { name: "正在重启 Bot" });
        const orbit = progress.locator(".operation-progress-dialog__orbit");
        await orbit.waitFor();
        await confirm.waitFor({ state: "hidden" });
        await page.waitForFunction(() => Number(getComputedStyle(document.querySelector(".operation-progress-dialog")).opacity) === 1);
        await progress.getByText("已完成", { exact: true }).waitFor();
        assert.equal(await progress.getByRole("progressbar").getAttribute("aria-valuenow"), null);
        const geometry = await progress.evaluate(node => {
          const dialog = node.getBoundingClientRect();
          const circle = node.querySelector(".operation-progress-dialog__orbit");
          const rect = circle.getBoundingClientRect();
          const track = node.querySelector(".task-progress-track").getBoundingClientRect();
          const style = getComputedStyle(circle, "::before");
          return { width: rect.width, height: rect.height, animation: style.animationName, railHeight: track.height,
            dialog: { x: dialog.x, y: dialog.y, right: dialog.right, bottom: dialog.bottom }, overflow: node.scrollWidth > node.clientWidth + 1 };
        });
        assert.equal(geometry.width, 88);
        assert.equal(geometry.height, 88);
        assert.equal(geometry.animation, "operation-progress-spin");
        assert.equal(geometry.railHeight, 6);
        assert.ok(geometry.dialog.x >= -1 && geometry.dialog.y >= -1 && geometry.dialog.right <= width + 1 && geometry.dialog.bottom <= height + 1 && !geometry.overflow, `restart fits viewport: ${JSON.stringify(geometry)}`);
        if (process.env.UI_TEST_RESTART_SCREENSHOT_DIR && (width === 390 || width === 1440)) {
          await page.screenshot({ path: path.join(process.env.UI_TEST_RESTART_SCREENSHOT_DIR, `restart-${theme}-${width}.png`) });
        }
        await page.keyboard.press("Escape");
        assert.ok(await progress.isVisible(), "pending restart cannot be visually dismissed");
        restartHealth = { ...health, boot_id: "fixture-after", restarting: false };
        const restored = page.getByRole("dialog", { name: "Bot 已恢复在线" });
        await restored.waitFor({ timeout: 10000 });
        assert.equal(await restored.getByRole("progressbar").count(), 0);
        assert.equal(await restored.locator(".operation-progress-dialog__orbit").count(), 0);
        assert.equal(await restored.getByText("已完成", { exact: true }).count(), 3);
        await restored.getByRole("button", { name: "关闭" }).click();
        console.log(`restart ${theme} ${width}x${height}: orbit, no estimated percentage, real phase recovery`);
      }
      assert.equal(restartRequests, 4);
      await page.unroute(healthRoute);
      await page.unroute(restartRoute);
      await page.evaluate(() => {
        const prefs = JSON.parse(localStorage.getItem("pallas_console_prefs_v1") || "{}");
        localStorage.setItem("pallas_console_prefs_v1", JSON.stringify({ ...prefs, motionPreference: "off" }));
      });
      await page.emulateMedia({ reducedMotion: "reduce" });
      for (const [width, height] of [[320, 700], [390, 844], [844, 390], [768, 844], [1024, 768], [1280, 720], [1440, 900]]) {
        setupRequired = true;
        await page.setViewportSize({ width, height });
        await page.goto(origin + "/pallas/", { waitUntil: "domcontentloaded" });
        await page.getByRole("heading", { name: "首次设置" }).waitFor();
        const setup = page.locator(".setup-wizard-page");
        await setup.getByText("ONEBOT_ACCESS_TOKEN", { exact: true }).waitFor();
        await setup.getByRole("link", { name: "连接指南" }).waitFor();
        const overflow = await setup.evaluate(node => [...node.querySelectorAll(".ui-surface-card, .setup-wizard-page__field, .setup-wizard-page__card-head")].filter(element => element.scrollWidth > element.clientWidth + 1).map(element => ({ class: element.className, scroll: element.scrollWidth, width: element.clientWidth })));
        assert.equal(overflow.length, 0, `setup cards fit viewport: ${JSON.stringify(overflow)}`);
        assert.ok(await setup.evaluate(node => [...node.querySelectorAll(".ui-surface-card")].every(element => {
          const rect = element.getBoundingClientRect();
          return rect.left >= 0 && rect.right <= window.innerWidth + 1;
        }) && document.documentElement.scrollWidth <= window.innerWidth + 1), "setup does not overflow horizontally");
        const continueButton = setup.getByRole("button", { name: "继续到 仪表盘" });
        assert.ok(await continueButton.isDisabled(), "unconfirmed setup blocks continuation");
        assert.ok(await setup.getByRole("button", { name: "更换密钥后可查看实例" }).isDisabled());
        if (process.env.UI_TEST_SCREENSHOT_DIR && (width === 390 || width === 1440)) {
          await page.screenshot({ path: path.join(process.env.UI_TEST_SCREENSHOT_DIR, `setup-${theme}-${width}-pending.png`) });
        }
        await setup.getByLabel("新密钥", { exact: true }).fill("fixture-secure-key");
        await setup.getByLabel("确认密钥", { exact: true }).fill("not-matching");
        await setup.getByRole("button", { name: "保存密钥" }).click();
        await setup.getByRole("alert").filter({ hasText: "两次输入不一致" }).waitFor();
        const before = setupWrites;
        await setup.getByLabel("确认密钥", { exact: true }).fill("fixture-secure-key");
        await setup.getByRole("button", { name: "保存密钥" }).click();
        await setup.getByText("已更换控制台密钥", { exact: true }).waitFor();
        assert.equal(setupWrites, before + 1);
        assert.ok(await continueButton.isEnabled());
        assert.equal(await setup.getByRole("link", { name: "查看实例与连接" }).getAttribute("href"), "/pallas/instances");
        if (process.env.UI_TEST_SCREENSHOT_DIR && (width === 390 || width === 1440)) {
          await page.screenshot({ path: path.join(process.env.UI_TEST_SCREENSHOT_DIR, `setup-${theme}-${width}-ready.png`) });
        }
        await continueButton.click();
        await page.waitForURL(url => /^\/pallas\/?$/.test(url.pathname));
        console.log(`setup ${theme} ${width}×${height}: required gate, validation, successful recheck, continuation`);
      }
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 844 });
        const instancesRoute = "**/pallas/api/instances*";
        await page.route(instancesRoute, route => route.fulfill({ json: {
          ok: true, data: { ...instances, nonebot_bots: [], db_bot_configs: [] },
        } }));
        await page.goto(origin + "/pallas/instances", { waitUntil: "domcontentloaded" });
        await page.getByText("暂无在线连接", { exact: true }).waitFor();
        const guidance = page.getByText("ONEBOT_ACCESS_TOKEN", { exact: true }).locator("..");
        await guidance.waitFor();
        await page.getByRole("link", { name: "连接指南" }).waitFor();
        assert.ok(await guidance.evaluate(element => element.scrollWidth <= element.clientWidth + 1));
        await page.unroute(instancesRoute);
      }
      for (const width of [320, 390, 560, 768]) {
        await page.setViewportSize({ width, height: 844 });
        for (const [route, count] of [
          ["friends-groups?self_id=10001#fg-friends", 2], ["friends-groups?self_id=10001#fg-groups", 2],
          ["database#db-group-configs", 1], ["instances", 1],
        ]) {
          await page.goto(origin + "/pallas/" + route, { waitUntil: "domcontentloaded" });
          const tables = page.locator(".table-wrap .console-card-table");
          await tables.nth(count - 1).locator("tbody tr").first().waitFor();
          for (const table of await tables.all()) {
            const row = table.locator("tbody tr").first();
            assert.equal(await row.evaluate(el => getComputedStyle(el).display), width <= 560 ? "grid" : "table-row");
            if (width > 560) continue;
            assert.ok(await table.evaluate(el => el.parentElement.scrollWidth <= el.parentElement.clientWidth + 1), route);
            assert.ok(await row.locator("td").evaluateAll(cells => cells.every(cell => cell.dataset.label)));
            const selectAll = table.locator("thead input");
            if (await selectAll.count()) {
              await selectAll.check();
              assert.ok(await row.locator("input").isChecked());
              await selectAll.uncheck();
            }
          }
        }
        console.log(`responsive tables ${theme} ${width}px: rows, long values and selection fit`);
      }
      directoryFixtureActive = true;
      for (const [width, height] of [[320, 700], [390, 844], [1440, 900]]) {
        directoryStatus = { ai_root: directoryRoot, deployment: "source", layout: "custom", detected: true, is_managed: true,
          can_select_root: true, can_clone: false, can_bootstrap: true, can_update: true, has_update: false,
          management_options: [{ path: directoryRoot, installed: true }, { path: "/home/bot/data/runtimes/pallas-bot-ai", installed: false }] };
        directoryWrites.length = 0;
        await page.setViewportSize({ width, height });
        await page.goto(origin + "/pallas/media?panel=service#media-install-runtime", { waitUntil: "domcontentloaded" });
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.getByRole("region", { name: "安装目录" }).getByText(directoryRoot, { exact: true }).waitFor();
        await page.getByRole("button", { name: "选择目录", exact: true }).click();
        const dialog = page.getByRole("dialog", { name: "选择媒体服务目录" });
        await dialog.waitFor();
        const box = await dialog.boundingBox();
        assert.ok(box.x >= 0 && box.x + box.width <= width + 1 && box.y >= 0 && box.y + box.height <= height + 1, "directory dialog fits viewport");
        assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "directory dialog does not overflow horizontally");
        await dialog.getByRole("button", { name: "浏览服务器" }).click();
        const picker = page.getByRole("dialog", { name: "选择服务器目录" });
        await picker.getByRole("button", { name: "选择此目录" }).click();
        await dialog.getByLabel("服务器绝对路径").fill(directoryTarget);
        await dialog.getByRole("button", { name: "核对目录" }).click();
        const confirmDirectory = page.getByRole("alertdialog");
        await confirmDirectory.waitFor();
        assert.equal(directoryWrites.length, 0, "no directory mutation before confirmation");
        await confirmDirectory.getByRole("button", { name: "设置安装目录" }).click();
        await page.locator(".console-toast__msg").filter({ hasText: "已设置安装目录" }).waitFor();
        assert.deepEqual(directoryWrites, [{ action: "manage", path: directoryTarget, expected: directoryRoot, installed: false, confirm: true }]);
        await page.getByRole("region", { name: "安装目录" }).getByText(directoryTarget, { exact: true }).waitFor();
        await page.locator(".console-toast").filter({ hasText: "已设置安装目录" }).getByRole("button", { name: "关闭提示" }).click();
        console.log(`media directory ${theme} ${width}px: scoped confirmation, no overflow, refreshed live directory`);
      }
      directoryFixtureActive = false;
      await checkMediaPolish(page, theme);
      for (const [width, height] of [[320, 700], [390, 844], [844, 390], [768, 844], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        await page.goto(origin + "/pallas/friends-groups?self_id=10001#fg-groups", { waitUntil: "domcontentloaded" });
        const heading = page.getByRole("heading", { name: "好友与群聊" });
        await page.getByRole("row", { name: /876543210.*模拟测试群/ }).getByRole("button", { name: "配置" }).waitFor();
        const before = (await heading.boundingBox()).y;
        await page.getByRole("row", { name: /876543210.*模拟测试群/ }).getByRole("button", { name: "配置" }).click();
        await page.getByRole("textbox", { name: "添加本群屏蔽词" }).fill("通知回归");
        await page.getByRole("button", { name: "保存", exact: true }).click();
        const toast = page.locator(".console-toast").filter({ hasText: "群配置已保存" });
        await toast.waitFor();
        await page.getByRole("dialog").waitFor({ state: "hidden" });
        assert.equal(await toast.count(), 1, "one global success toast");
        assert.equal(await page.locator(".friends-groups-page .alert--ok").count(), 0, "no inline success banner");
        const box = await toast.boundingBox();
        assert.ok(box.x >= 0 && box.x + box.width <= width + 1, "toast fits viewport");
        const mobile = width < 768 || (width < 1024 && height < 540);
        const tabbar = page.locator(".shell-mobile-tabbar");
        if (mobile) {
          const bottom = await tabbar.isVisible() ? (await tabbar.boundingBox()).y : height;
          assert.ok(Math.abs(bottom - (box.y + box.height) - 12) <= 2, "phone toast stays above the navigation or viewport bottom");
        } else {
          assert.ok(Math.abs(box.y - 16) <= 1, "desktop and tablet toast remains at top");
        }
        assert.ok(Math.abs((await heading.boundingBox()).y - before) <= 1, "toast does not shift the page title");
        await toast.getByRole("button", { name: "关闭提示" }).click();
        await toast.waitFor({ state: "hidden" });
        console.log(`group save toast ${theme} ${width}×${height}: placement, no layout shift, dismissible`);
      }
      for (const width of [320, 390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const previousPrefs = width >= 768 ? await page.evaluate(() => {
          const value = localStorage.getItem("pallas_console_prefs_v1");
          localStorage.setItem("pallas_console_prefs_v1", JSON.stringify({ ...JSON.parse(value || "{}"), sidebarWidth: "compact" }));
          return value;
        }) : null;
        fontDownload = { status: "running", received: 217 * 1048576, percent: null };
        await page.goto(origin + "/pallas/preferences", { waitUntil: "domcontentloaded" });
        const font = page.locator(".prefs-font-status");
        await font.getByText("Bot 下载中").waitFor({ timeout: 5000 });
        await font.getByText("217 MiB").waitFor();
        assert.equal(await font.getByRole("progressbar").count(), 0);
        assert.ok(await font.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "font status overflows");
        fontDownload = { status: "running", received: 100 * 1048576, percent: 46 };
        await font.getByRole("progressbar", { name: "字体下载进度" }).waitFor();
        assert.equal(await font.getByRole("progressbar").getAttribute("aria-valuenow"), "46");
        assert.ok(await font.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "font progress overflows");
        fontDownload = { status: "ready", received: 0, percent: 100 };
        await font.getByText("Bot 已安装").waitFor();
        console.log(`font download ${theme}/${surfaceStyle} ${width}px: bytes, progress and installed states fit`);
        if (width < 768) {
          const topbar = page.locator(".shell__mobile-topbar .shell__brand-versions");
          assert.equal(await topbar.locator(".shell__brand-version-label").count(), 1);
          await topbar.click();
          const versionDetails = page.getByRole("dialog", { name: "版本信息" });
          await versionDetails.getByText("v4.7.1-2-ge1144a9", { exact: true }).waitFor();
          await page.keyboard.press("Escape");
          await versionDetails.waitFor({ state: "hidden" });
          await page.getByRole("button", { name: "打开菜单" }).click();
        }
        const brand = page.locator(width < 768 ? ".shell-mobile-nav__brand-block" : ".shell__sidebar .shell__brand");
        await brand.getByText("PBWebUI", { exact: true }).waitFor();
        await brand.getByText("已连接", { exact: true }).waitFor();
        assert.equal(await brand.locator(".shell__brand-versions").count(), 0, "sidebar version labels are absent");
        assert.ok(await brand.evaluate(node => node.scrollWidth <= node.clientWidth + 1), "sidebar brand fits");
        const tools = page.locator(width < 768 ? ".shell-mobile-nav__tools" : ".shell__sidebar-tools");
        await tools.locator(".shell__sidebar-restart").first().waitFor();
        const actions = await tools.locator(".shell__quick-nav-trigger, .shell__sidebar-restart, .shell__sidebar-exit").evaluateAll(nodes => nodes.map(node => {
          const style = getComputedStyle(node);
          return { radius: style.borderTopLeftRadius, weight: style.fontWeight, size: style.fontSize, color: style.color,
            iconInset: node.querySelector("svg").getBoundingClientRect().left - node.getBoundingClientRect().left };
        }));
        const bodyColor = await page.evaluate(() => getComputedStyle(document.body).color);
        assert.ok(actions.length >= 3 && actions.every(item => item.size === "14px" && item.color === bodyColor) &&
          actions.slice(1).every(item => item.weight === "500" &&
          item.radius === actions[0].radius && Math.abs(item.iconInset - actions[0].iconInset) <= 1), "sidebar actions alignment");
        const nav = page.locator(width < 768 ? ".shell-mobile-nav__links" : "nav.shell__nav");
        const normalLabel = nav.locator(width < 768 ? ".shell-mobile-nav__link:not(.is-router-active):not(.shell__nav-group-toggle) .shell__nav-label" :
          ".shell__nav-link:not(.is-router-active) .shell__nav-label").first();
        assert.equal(await normalLabel.evaluate(node => getComputedStyle(node).fontWeight), "400", "ordinary nav labels should not be bold");
        assert.equal(await normalLabel.evaluate(node => getComputedStyle(node).fontSize), "14px", "nav label uses shared 14px");
        assert.ok(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--font-sans").trim().startsWith('"Pallas MiSans"')), "self-hosted font precedes local faces");
        const selected = nav.locator(width < 768 ? ".shell-mobile-nav__link.is-router-active .shell__nav-label" : ".shell__nav-link.is-router-active .shell__nav-label").first();
        assert.equal(await selected.evaluate(node => getComputedStyle(node).fontWeight), "500", "selected nav labels should use medium weight");

        if (width < 768) await page.keyboard.press("Escape");
        else if (previousPrefs !== null) await page.evaluate(value => localStorage.setItem("pallas_console_prefs_v1", value), previousPrefs);

      }
      simulateMissingFont = false;
      // Search landing reveals the exact field in the correct section; it never focuses an input.
      for (const width of theme === "light" ? [1440, 390] : [390]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(origin + "/pallas/settings", { waitUntil: "domcontentloaded" });
        await page.getByRole("button", { name: width < 1024 ? "全局搜索" : "打开快速导航", exact: true }).first().click();
        const searchDialog = page.getByRole("dialog", { name: "全局搜索" });
        await searchDialog.getByRole("combobox", { name: "全局搜索" }).fill("邮件服务器");
        await searchDialog.getByRole("option", { name: /邮件服务器/ }).first().click();
        const field = page.locator('[data-config-field="smtp_server"]');
        await field.waitFor();
        await page.locator("[data-config-search-highlight]").waitFor();
        assert.ok(await field.evaluate(el => !!el.closest("[data-config-search-highlight]")), "exact configuration highlight");
        assert.ok(await page.evaluate(() => !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)), "do not focus editable fields");
      }
      await page.goto(origin + "/pallas/inbound-filter", { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => Array.from(document.querySelectorAll("input, textarea"))
        .some(field => field.value === "示例全局词"));
      for (const width of [320, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const name of ["Bot", "群"]) {
          await page.getByRole("tab", { name: name === "Bot" ? "Bot 词表" : "群词表" }).click();
          const selector = page.getByRole("combobox", { name: "选择" + name });
          await selector.waitFor();
          const assertTypeIcon = async () => {
            const icons = await selector.locator(name === "Bot" ? "svg.lucide-bot" : "svg.lucide-users").all();
            let visible = 0;
            for (const icon of icons) if (await icon.isVisible()) visible++;
            assert.equal(visible, 1, `${name} selector displays one type icon at ${width}px`);
          };
          await assertTypeIcon();
          const box = await selector.boundingBox();
          assert.ok(box.x >= 0 && box.x + box.width <= width, `${name} selector fits ${width}px`);
          assert.ok(box.width <= 193, `${name} selector stays compact at ${width}px`);
          if (!(await page.getByRole("textbox", { name: name + "屏蔽词" }).isVisible())) {
            await selector.click();
            await page.getByRole("option", { name: name === "Bot" ? /模拟测试账号.*10001/ : "模拟测试群（876543210）" }).click();
          }
          const editor = page.getByRole("textbox", { name: name + "屏蔽词" });
          await editor.waitFor();
          await assertTypeIcon();
          if (name === "Bot") await page.getByRole("button", { name: "移除 示例" }).waitFor();
        }
        assert.ok(await page.locator(".page-viewport__body").evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      }
      // Each saved local provider owns its runtime and tier tabs, no duplicate directory entry.
      for (const [width, height] of [[1440, 900], [1280, 720], [1024, 768], [768, 844], [390, 844], [320, 700], [844, 390]]) {
        await page.setViewportSize({ width, height });
        await page.goto(origin + "/pallas/ai/config/provider?panel=runtime", { waitUntil: "domcontentloaded" });
        const view = page.getByRole("tablist", { name: "服务商配置视图" });
        await view.getByRole("tab", { name: "运行管理" }).waitFor();
        assert.equal(await view.getByRole("tab", { name: "运行管理" }).getAttribute("aria-selected"), "true");
        await page.getByText("配置模型：ollama-a-model", { exact: true }).waitFor();
        assert.equal(await page.getByLabel("GPU 层数", { exact: true }).inputValue(), "2");
        const tabs = await view.evaluate(el => ({ width: el.clientWidth, scroll: el.scrollWidth,
          labels: [...el.querySelectorAll(".seg-tabs__label")].map(t => ({ client: t.clientWidth, scroll: t.scrollWidth })) }));
        assert.ok(tabs.scroll <= tabs.width + 1 && tabs.labels.every(label => label.scroll <= label.client + 1), "Ollama tab labels must fit " + JSON.stringify(tabs));
        if (width < 1180) {
          await page.getByRole("combobox", { name: "切换服务商" }).click();
          await page.getByRole("option", { name: "ollama-b", exact: true }).click();
        } else {
          await page.getByRole("list", { name: "服务商列表" }).getByRole("button", { name: /ollama-b/ }).click();
        }
        await view.getByRole("tab", { name: "运行管理" }).click();
        await page.getByText("配置模型：ollama-b-model", { exact: true }).waitFor();
        assert.equal(await page.getByLabel("GPU 层数", { exact: true }).inputValue(), "8");
        assert.equal(await page.getByText("配置模型：ollama-a-model", { exact: true }).count(), 0);
        await page.getByRole("button", { name: "重载模型", exact: true }).click();
        await page.getByRole("button", { name: "重载模型", exact: true }).waitFor();
        await view.getByRole("tab", { name: "模型分档" }).click();
        const toggle = page.getByRole("checkbox", { name: "启用 Ollama 多模型" });
        await toggle.waitFor();
        assert.equal(await toggle.isChecked(), false);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "Ollama config document overflow");
        assert.deepEqual(ollamaWrites.at(-1), { provider: "ollama-b", key: "/common-config/llm/model-admin/reload" });
        console.log(`Ollama instances ${width}×${height} ${theme}: scoped status, actions, tier tabs fit`);
      }
      // Provider tools and task routing share the compact mobile layout without an empty third tab.
      for (const width of theme === "light" ? [1440, 768, 390, 320] : [390]) {
        await page.setViewportSize({ width, height: 900 });
        // The legacy Ollama redirect deliberately preserves selected provider in history state.
        // Enter from a different route so this assertion observes a genuinely fresh provider page.
        await page.goto(origin + "/pallas", { waitUntil: "domcontentloaded" });
        await page.goto(origin + "/pallas/ai/config/provider", { waitUntil: "domcontentloaded" });
        const currency = page.getByRole("combobox", { name: "默认计费币种" });
        await currency.waitFor();
        assert.equal(await currency.count(), 1);
        await page.getByText("选择服务商查看模型与连接", { exact: true }).waitFor();
        assert.equal(await page.getByRole("tab", { name: "模型列表", exact: true }).count(), 0);
        if (width < 1180) {
          const controls = await Promise.all([
            page.getByRole("combobox", { name: "切换服务商" }).boundingBox(),
            currency.boundingBox(),
            page.getByRole("button", { name: "添加服务商", exact: true }).boundingBox(),
          ]);
          assert.ok(controls.every(box => box && Math.abs(box.y - controls[0].y) <= 2), "provider tools do not share a row");
          assert.ok(controls.every(box => box.x >= 0 && box.x + box.width <= width + 1), "provider tool overflow");
        }
        if (width < 1180) {
          await page.getByRole("combobox", { name: "切换服务商" }).click();
          await page.getByRole("option", { name: "cpa", exact: true }).click();
        } else {
          await page.getByRole("list", { name: "服务商列表" }).getByRole("button", { name: /cpa/ }).click();
        }
        await page.getByRole("tab", { name: "模型列表", exact: true }).waitFor();
        await page.getByRole("tab", { name: "任务编排", exact: true }).click();
        const taskTabs = page.getByRole("tablist", { name: "任务编排视图" });
        await taskTabs.waitFor();
        const tabs = await taskTabs.evaluate(el => ({
          width: el.clientWidth, children: [...el.querySelectorAll('[role="tab"]')].map(t => t.getBoundingClientRect().width),
        }));
        assert.equal(tabs.children.length, 2);
        assert.ok(Math.abs(tabs.children[0] - tabs.children[1]) <= 1 && tabs.children.reduce((sum, w) => sum + w, 0) >= tabs.width - 10, "task tabs leave empty space");
        const row = page.getByRole("list", { name: "常用任务" }).getByRole("listitem").first();
        await row.getByText("gpt-6.1-terra", { exact: true }).waitFor();
        await row.getByText("deepseek-flash", { exact: true }).waitFor();
        assert.ok(await row.evaluate(el => el.scrollWidth - el.clientWidth <= 1), "task row overflow");
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "model config document overflow");
        console.log(`provider & task controls ${width}px ${theme}: aligned and no clipping`);
      }
      await page.setViewportSize({ width: 390, height: 900 });
      await page.goto(origin + "/pallas/update", { waitUntil: "domcontentloaded" });
      await page.getByRole("button", { name: "网络与镜像" }).click();
      const networkDialog = page.locator(".git-mirror-dialog");
      await networkDialog.getByRole("heading", { name: "网络与镜像", exact: true }).waitFor();
      const probeButton = networkDialog.getByRole("button", { name: "测试连接", exact: true });
      for (const [response, label] of [
        [{ ok: false, elapsed_ms: 331, error: "GitHub 返回 HTTP 403" }, "访问被拒绝"],
        [{ ok: false, elapsed_ms: 331, failure_kind: "rate_limited", http_status: 403, error: "GitHub API 限流（HTTP 403）" }, "请求限流"],
        [{ ok: false, elapsed_ms: 200, failure_kind: "network_error", error: "GitHub 请求连接异常（ConnectError）" }, "连接异常"],
        [{ ok: true, elapsed_ms: 100, auth_mode: "token", rate_limit: 5000, remaining: 4921, reset_at: now + 900 }, "连通正常"],
      ]) {
        probeResponse = response;
        await probeButton.click();
        await networkDialog.getByText(label, { exact: true }).waitFor();
      }
      await networkDialog.getByText("令牌验证通过").waitFor();
      await networkDialog.getByText(/API 剩余 4921/).waitFor();
      console.log(`proxy diagnostic ${theme}: legacy 403, rate limit, transport failure, success distinguished`);
      for (const width of theme === "light" ? [1440, 390, 320] : [390]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(origin + "/pallas/ai/tasks?tab=turns", { waitUntil: "domcontentloaded" });
        const summary = page.getByRole("region", { name: /聊天回合统计/ });
        await summary.getByText("40", { exact: true }).waitFor();
        await summary.getByText("22", { exact: true }).waitFor();
        const turns = page.getByRole("list", { name: "最近回合列表" });
        await turns.getByText("实际聊天回复").waitFor();
        assert.ok((await turns.textContent()).includes("原因：群友正在交谈"));
        const newTurn = turns.locator("li").first();
        for (const kind of ["bot", "group", "user"]) assert.ok(await newTurn.locator(`[data-task-scope="${kind}"]`).isVisible());
        assert.equal(await turns.locator("li").nth(1).locator("[data-task-scope]").count(), 0, "old anonymized rows cannot fabricate scope");
        const [search, state, layer] = await Promise.all([
          page.getByRole("searchbox", { name: "原因代码" }).boundingBox(),
          page.getByRole("combobox", { name: "状态" }).boundingBox(),
          page.getByRole("combobox", { name: "阶段" }).boundingBox(),
        ]);
        assert.ok(width > 1024 ? search.x < state.x && state.x < layer.x : search.y < state.y && search.y < layer.y,
          "chat turn search follows shared left/top layout");
        assert.ok(await summary.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "chat turn metrics fit");
        assert.ok(await turns.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "chat turn list fits");
        await assertTaskRecordColumns(turns, width);
        assert.ok((await turns.locator(".task-record-diagnostics").nth(1).textContent()).includes("原因：群友正在交谈"));
        assert.ok((await turns.locator(".task-record-columns > :last-child").first().textContent()).includes("回复：实际聊天回复"));
        await turns.getByRole("button", { name: "查看回合详情：aaaaaaaa" }).click();
        const detail = page.getByRole("region", { name: "回合详情" });
        await detail.getByText("实际聊天回复", { exact: true }).waitFor();
        assert.ok(await page.getByRole("searchbox", { name: "原因代码" }).isVisible(), "chat search retained in detail");
        await assertPinnedDetailHeader(page, detail);
        await detail.getByRole("button", { name: "将实际回复添加到过滤词" }).click();
        const modal = page.getByRole("dialog", { name: "添加过滤词" });
        await modal.waitFor();
        assert.equal(await modal.getByRole("textbox", { name: "屏蔽词" }).inputValue(), "实际聊天回复");
        await modal.getByText("10001", { exact: true }).waitFor();
        await modal.getByText("20002", { exact: true }).waitFor();
        assert.ok(await modal.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "filter modal fits");
        await page.keyboard.press("Escape");
        await modal.waitFor({ state: "hidden" });
        await detail.getByText("最早 → 最新").waitFor();
        const timeline = detail.getByRole("region", { name: "回合时间线" });
        await timeline.getByText("会话理解").waitFor();
        await timeline.getByText("候选数", { exact: true }).waitFor();
        await timeline.getByText("选题耗时 125 ms", { exact: true }).waitFor();
        assert.equal(await timeline.getByText("简单求助", { exact: true }).count(), 0);
        assert.equal(await timeline.getByText("light_help", { exact: true }).count(), 0);
        await timeline.getByRole("button", { name: "展开诊断详情" }).click();
        await timeline.getByText("handler_entered", { exact: true }).waitFor();
        await timeline.getByText("简单求助", { exact: true }).waitFor();
        await timeline.getByText("light_help", { exact: true }).waitFor();
        await timeline.getByText("判断方式", { exact: true }).waitFor();
        assert.ok(await timeline.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "expanded diagnostics fit viewport");
        await timeline.getByRole("button", { name: "收起诊断详情" }).click();
        const ambientFilter = page.getByRole("combobox", { name: "主动观察原因" });
        await ambientFilter.click();
        await page.getByRole("option", { name: "选题目标无效" }).click();
        assert.equal(await page.getByRole("searchbox", { name: "原因代码" }).inputValue(), "ambient_invalid_target");
        console.log(`chat turn summaries, identities, reply and filter dialog ${theme} ${width}px`);
      }
      // Repeater archive: use the actual production shell, including the shared task detail workspace.
      for (const width of theme === "light" ? [1440, 768, 390, 320] : [390]) {
        await page.setViewportSize({ width, height: width >= 768 ? 900 : 844 });
        await page.goto(origin + "/pallas/tasks?tab=repeater", { waitUntil: "domcontentloaded" });
        if (width <= 560) {
          const tabs = page.getByRole("tablist", { name: "任务类型" });
          await tabs.getByRole("tab", { name: "复读记录", selected: true }).waitFor();
          await page.evaluate(() => document.fonts.ready);
          const labelsFit = await tabs.locator(".seg-tabs__label").evaluateAll(labels =>
            labels.every(label => label.scrollWidth <= label.clientWidth + 1));
          assert.ok(labelsFit, `task tab labels fit at ${width}px`);
          await page.locator('[data-ui-zone="tasks"]').getByRole("button", { name: "刷新", exact: true }).first().waitFor();
        }
        const search = page.getByRole("searchbox", { name: "消息 ID 或关键词" });
        await search.fill("归档关键词");
        const archiveList = page.getByRole("list", { name: "归档记录" });
        await archiveList.locator('[data-task-scope="bot"] svg.lucide-bot').first().waitFor();
        assert.ok(await archiveList.locator('[data-task-scope="group"] svg.lucide-users').first().isVisible(), "repeater group icon");
        assert.ok(await archiveList.locator('[data-task-scope="user"]').first().isVisible(), "repeater user icon");
        assert.ok(await archiveList.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "repeater metadata fits");
        await assertTaskRecordColumns(archiveList, width);
        assert.ok((await archiveList.locator(".task-record-diagnostics").first().textContent()).includes("原因：无候选"));
        assert.ok((await archiveList.locator(".task-record-columns > :last-child").nth(1).textContent()).includes("回复：已投递的复读正文"));
        assert.ok((await archiveList.textContent()).includes("原因：无候选"));
        assert.ok((await archiveList.textContent()).includes("回复：已投递的复读正文"));
        await page.getByRole("button", { name: /消息 ID -456/ }).click();
        const detail = page.getByRole("region", { name: "复读详情" });
        await detail.waitFor();
        await detail.getByRole("region", { name: "耗时明细" }).waitFor();
        assert.equal(await page.getByRole("list", { name: "归档记录" }).count(), 0);
        await page.getByText("没有合适话题").waitFor();
        assert.ok(await search.isVisible() && await page.getByRole("button", { name: "返回实时" }).isVisible(), "archive tools retained in detail");
        await assertPinnedDetailHeader(page, detail);
        const layout = await page.evaluate(() => {
          const body = document.querySelector(".page-viewport__body");
          const steps = [...document.querySelectorAll(".repeater-record-step:not(.repeater-record-step--header)")];
          const scopes = [...document.querySelectorAll('.repeater-scope__trigger, .page-masthead [role="combobox"]')].map(el => el.getBoundingClientRect());
          const panel = document.querySelector(".ai-task-detail");
          const nav = document.querySelector(".ai-task-detail-navigation");
          const navVisible = getComputedStyle(nav).display !== "none";
          const scopeOverlap = scopes.length >= 2 && Math.abs(scopes[0].top - scopes[1].top) < 8 ? scopes[0].right - scopes[1].left : 0;
          return { doc: document.documentElement.scrollWidth - innerWidth, body: body.scrollWidth - body.clientWidth,
            steps: steps.map(el => el.scrollWidth - el.clientWidth), scopeOverlap,
            navVisible, sideBySide: nav.getBoundingClientRect().right <= panel.getBoundingClientRect().left + 1 };
        });
        assert.ok(layout.doc <= 1 && layout.body <= 1 && layout.steps.every(n => n <= 1) && layout.scopeOverlap <= 1, `repeater archive ${width}px ${JSON.stringify(layout)}`);
        assert.equal(layout.navVisible, width === 1440, `repeater archive ${width}px navigation visibility`);
        if (layout.navVisible) {
          assert.ok(layout.sideBySide, "desktop navigation must be left of detail");
          const nav = page.getByRole("navigation", { name: "切换复读记录" });
          await nav.getByRole("button", { name: /消息 ID -457/ }).click();
          await detail.getByRole("region", { name: "消息正文" }).getByText("归档关键词：另一条模拟消息", { exact: true }).waitFor();
          await nav.getByRole("button", { name: /消息 ID -456/ }).click();
          await detail.getByRole("region", { name: "消息正文" }).getByText("归档关键词：模拟复读消息", { exact: true }).waitFor();
        }
        await detail.getByRole("button", { name: "返回列表" }).click();
        await page.getByRole("list", { name: "归档记录" }).waitFor();
        assert.equal(await page.getByRole("region", { name: "复读详情" }).count(), 0);
        console.log(`repeater archive ${theme} ${width}px: separate detail, navigation and return fit`);
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(origin + "/pallas/charts", { waitUntil: "domcontentloaded" });
      const todayPreset = page.getByRole("button", {name: "今日", exact: true});
      await todayPreset.waitFor();
      assert.equal(await todayPreset.getAttribute("aria-pressed"), "true", "data dashboard defaults to today");
      const dateFilter = page.locator(".date-mode-filter").first();
      for (const width of [320, 390, 441, 640, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const geometry = await dateFilter.evaluate(el => {
          const buttons = [...el.querySelectorAll(".date-mode-filter__presets button")];
          const icons = buttons.map(button => button.querySelector("svg"));
          const boxes = buttons.map(button => button.getBoundingClientRect());
          return { visible: icons.every(icon => icon && getComputedStyle(icon).display !== "none" && icon.getBoundingClientRect().width > 0),
            overflow: el.scrollWidth - el.clientWidth, singleRow: boxes.every(box => Math.abs(box.y - boxes[0].y) <= 1) };
        });
        assert.ok(geometry.visible && geometry.overflow <= 1, `date shortcut icons remain visible without overflow at ${width}px`);
        if (width >= 390) assert.ok(geometry.singleRow, `date shortcuts fit in one row at ${width}px`);
      }

      const body = page.locator(".page-viewport__body");
      await body.waitFor();
      await page.getByRole("heading", { name: "数据看板" }).waitFor();
      await page.waitForFunction(({ theme, surfaceStyle }) =>
        document.documentElement.dataset.theme === theme && document.documentElement.dataset.surface === surfaceStyle,
      { theme, surfaceStyle });
      const sizes = theme === "light"
        ? [[1440, 900], [1280, 720], [1024, 768], [1023, 768], [768, 800], [390, 844], [402, 681], [430, 932], [320, 700], [874, 402]]
        : [[1440, 900], [390, 844]];
      for (const [width, height] of sizes) {
        const label = `${theme}/${surfaceStyle} ${width}×${height}`;
        await page.setViewportSize({ width, height });
        await page.waitForFunction(narrow => !!document.querySelector(".shell__mobile-topbar") === narrow, width < 1024);
        // Wait for layout after viewport resize and reset the independent scroller.
        await body.evaluate(el => { el.scrollTop = 0; });
        const snapshot = await page.evaluate(() => {
          const content = document.querySelector(".page-viewport__body");
          const header = document.querySelector(".page-masthead");
          const toolbar = document.querySelector(".charts-page > .chrome-tools");
          const controls = [...document.querySelectorAll(".page-masthead__actions button, .charts-page > .chrome-tools button, .charts-page > .chrome-tools input")]
            .filter(el => el.getBoundingClientRect().width > 0)
            .map(el => ({ height: Math.round(el.getBoundingClientRect().height), label: el.getAttribute("aria-label") ?? el.textContent }));
          return {
            titleTop: header.getBoundingClientRect().top,
            toolbarTop: toolbar.getBoundingClientRect().top,
            toolbarBottom: toolbar.getBoundingClientRect().bottom,
            bodyTop: content.getBoundingClientRect().top,
            bodyHeight: content.clientHeight,
            bodyOverflow: content.scrollWidth - content.clientWidth,
            docOverflow: document.documentElement.scrollWidth - innerWidth,
            overflow: getComputedStyle(content).overflowY,
            controls,
          };
        });
        assert.equal(snapshot.overflow, "auto", label + " body must scroll");
        assert.ok(snapshot.bodyHeight > 0, label + " scroll area must remain visible");
        assert.ok(snapshot.bodyTop + 1 >= snapshot.toolbarBottom, label + " fixed tools must not overlap scrolling body");
        assert.ok(snapshot.docOverflow <= 1 && snapshot.bodyOverflow <= 1, label + " horizontal overflow " + JSON.stringify(snapshot));
        assert.ok(snapshot.controls.length > 0 && snapshot.controls.every(c => c.height === 40), label + " toolbar height " + JSON.stringify(snapshot.controls));
        await body.evaluate(el => { el.scrollTop = 250; });
        const scrolled = await page.evaluate(() => ({
          top: document.querySelector(".page-viewport__body").scrollTop,
          title: document.querySelector(".page-masthead").getBoundingClientRect().top,
          toolbar: document.querySelector(".charts-page > .chrome-tools").getBoundingClientRect().top,
        }));
        assert.ok(scrolled.top > 0, label + " expected a nonempty scroll range");
        assert.ok(Math.abs(scrolled.title - snapshot.titleTop) <= 1 && Math.abs(scrolled.toolbar - snapshot.toolbarTop) <= 1, label + " title or toolbar moved");
        const mobileBar = page.getByRole("navigation", { name: "底部导航" });
        if (width < 768 && height >= 540) {
          const tabs = await mobileBar.evaluate(el => [...el.querySelectorAll("a, button")].map(item => {
            const rect = item.getBoundingClientRect();
            const text = item.querySelector(".shell-mobile-tabbar__label");
            return { label: text.textContent, width: rect.width, height: rect.height, left: rect.left, right: rect.right,
              // The separate search is icon-only; its intentionally hidden label is not a clipped visible label.
              overflow: text.classList.contains("sr-only") && item.getAttribute("aria-label") === "全局搜索"
                ? 0 : text.scrollWidth - text.clientWidth };
          }));
          assert.deepEqual(tabs.map(tab => tab.label), ["仪表盘", "任务", "AI 观测", "更多", "搜索"]);
          assert.ok(tabs.every(tab => tab.width >= 44 && tab.height >= 44 && tab.left >= 0 && tab.right <= width && tab.overflow <= 1), label + " mobile shortcuts too small or clipped " + JSON.stringify(tabs));
          assert.equal(await page.getByRole("button", { name: "全局搜索", exact: true }).count(), 1);
          assert.equal(await mobileBar.getByRole("button", { name: "全局搜索" }).count(), 1);
          const more = mobileBar.getByRole("button", { name: "更多" });
          await more.focus();
          await page.keyboard.press("Enter");
          const drawer = page.getByRole("dialog", { name: "主导航" });
          await drawer.waitFor();
          await drawer.getByRole("link", { name: "插件列表" }).waitFor();
          assert.ok(await drawer.getByRole("link", { name: "AI 工作区" }).isVisible());
          await page.keyboard.press("Escape");
          await drawer.waitFor({ state: "hidden" });
          await page.waitForFunction(() => document.activeElement?.textContent?.trim() === "更多");
          console.log(label + ": five usable shortcuts; More drawer and keyboard focus");
        } else {
          assert.ok(!await mobileBar.isVisible(), label + " tab bar should not cover tablet/short/desktop layouts");
          if (width < 1024) assert.equal(await page.getByRole("button", { name: "全局搜索", exact: true }).count(), 1, label + " fallback search missing");
        }
        console.log(label + ": fixed header, 40px tools, scroll, no horizontal overflow");
      }
      // The dashboard's Bot segments are portions of the used fills, not total-capacity bars.
      await page.goto(origin + "/pallas/", { waitUntil: "domcontentloaded" });
      await page.getByText("Bot 独占", { exact: false }).waitFor();
      await page.getByText("今日 API 调用", { exact: true }).waitFor();
      await page.getByText("今日消息收发", { exact: true }).waitFor();
      const connectionPulse = page.getByRole("img", { name: /Bot 心跳：已连接，连接状态示意，非实测心跳/ });
      await connectionPulse.waitFor();
      assert.equal(await connectionPulse.getAttribute("data-state"), "connected");
      assert.equal(await page.getByText(/Matcher 异常/).count(), 0, "dashboard does not duplicate Matcher logs");
      for (const [width, height] of [[1440, 900], [1280, 720], [1024, 768], [768, 1024], [667, 375], [390, 844], [320, 700]]) {
        await page.setViewportSize({ width, height });
        const stats = await page.evaluate(() => {
          const fills = [...document.querySelectorAll(".home-sys-card__bot-fill")];
          const swatch = document.createElement("span");
          swatch.style.backgroundColor = "var(--text-dim)";
          document.body.append(swatch);
          const dimColor = getComputedStyle(swatch).backgroundColor;
          swatch.remove();
          const keys = [...document.querySelectorAll(".home-sys-card__bot-key")].map(el => getComputedStyle(el).backgroundColor);
          const segment = fills.map(el => ({
            share: el.getBoundingClientRect().width / el.parentElement.getBoundingClientRect().width,
            color: getComputedStyle(el).backgroundColor,
            parentColor: getComputedStyle(el.parentElement).backgroundColor,
          }));
          const label = [...document.querySelectorAll(".metric-tile__label")].find(el => el.textContent.includes("API 调用 / 插件执行"));
          const details = [...document.querySelectorAll(".home-sys-card__bot-detail, .home-acct-tile__label")];
          return {
            segment, keys, dimColor, labelOverflow: label.scrollWidth - label.clientWidth,
            detailOverflow: details.map(el => el.scrollWidth - el.clientWidth),
            docOverflow: document.documentElement.scrollWidth - innerWidth,
          };
        });
        assert.equal(stats.segment.length, 2);
        assert.ok(Math.abs(stats.segment[0].share - .25) < .025 && Math.abs(stats.segment[1].share - .2) < .025);
        assert.ok(stats.segment.every(x => x.color !== x.parentColor && x.color === stats.dimColor), "Bot segment must use a distinct neutral tone");
        assert.deepEqual(stats.keys, [stats.dimColor, stats.dimColor], "Both legend keys must match Bot share");
        const pulse = await connectionPulse.evaluate(el => {
          const wave = el.querySelector(".home-acct-pulse__wave");
          const trace = el.querySelector(".home-acct-pulse__trace");
          const card = el.closest(".home-card--acct").getBoundingClientRect();
          const sys = document.querySelector(".home-card--sys").getBoundingClientRect();
          const box = wave.getBoundingClientRect();
          return { equalHeight: Math.abs(card.height - sys.height) <= 1, docked: card.top === sys.top,
            overflow: el.scrollWidth - el.clientWidth, contained: box.left >= card.left && box.right <= card.right,
            traceMotion: getComputedStyle(trace).animationName,
            scan: getComputedStyle(el.querySelector(".home-acct-pulse__scan")).display };
        });
        assert.ok(pulse.overflow <= 1 && pulse.contained && (!pulse.docked || pulse.equalHeight) &&
          pulse.traceMotion === "none" && pulse.scan === "none",
          `dashboard connection pulse fits and remains static with reduced motion: ${JSON.stringify(pulse)}`);
        assert.ok(stats.docOverflow <= 1 && stats.labelOverflow <= 1 && stats.detailOverflow.every(x => x <= 1),
          theme + " " + width + " dashboard labels overflow " + JSON.stringify(stats));
        console.log(theme + " " + width + ": dashboard resource segments and complete KPI labels");
      }
      await page.emulateMedia({ reducedMotion: "no-preference" });
      const motion = await connectionPulse.evaluate(el => {
        const root = document.documentElement;
        const saved = root.dataset.motion;
        const trace = el.querySelector(".home-acct-pulse__trace");
        const names = ["off", "gentle", "standard"].map(mode => {
          root.dataset.motion = mode;
          return getComputedStyle(trace).animationName;
        });
        const dot = el.querySelector(".home-acct-pulse__dot");
        const scan = dot.getAnimations()[0];
        const tail = el.querySelector(".home-acct-pulse__scan path");
        const errors = [.22, .58, .85].map(progress => {
          for (const animation of [scan, tail.getAnimations()[0]]) {
            animation.pause();
            animation.currentTime = animation.effect.getTiming().duration * progress;
          }
          const head = -parseFloat(getComputedStyle(tail).strokeDashoffset) / 100;
          const target = trace.getPointAtLength(trace.getTotalLength() * head).matrixTransform(trace.getScreenCTM());
          const point = new DOMPoint().matrixTransform(dot.getScreenCTM());
          return Math.hypot(target.x - point.x, target.y - point.y);
        });
        root.dataset.motion = saved;
        return { names, errors };
      });
      assert.deepEqual(motion.names, ["none", "home-acct-pulse-gentle", "none"]);
      assert.ok(motion.errors.every(error => error < 1), `pulse dot follows trace: ${motion.errors}`);
      await page.emulateMedia({ reducedMotion: "reduce" });
      // The resource category also remains neutral with a colored accent.
      const savedHomePrefs = await page.evaluate(() => localStorage.getItem("pallas_console_prefs_v1"));
      await page.evaluate(() => {
        const key = "pallas_console_prefs_v1";
        const prefs = JSON.parse(localStorage.getItem(key));
        localStorage.setItem(key, JSON.stringify({ ...prefs, uiPreset: "gs", accentPreset: "emerald" }));
      });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.getByText("今日消息收发", { exact: true }).waitFor();
      await page.locator(".home-sys-card__bot-fill").first().waitFor();
      const colored = await page.evaluate(() => {
        const root = document.documentElement;
        return { preset: root.dataset.uiPreset, accent: root.dataset.accent,
          fills: [...document.querySelectorAll(".home-sys-card__bot-fill")].map(el => ({
            bot: getComputedStyle(el).backgroundColor,
            parent: getComputedStyle(el.parentElement).backgroundColor,
            legend: getComputedStyle(el.closest(".home-sys-card").querySelector(".home-sys-card__bot-key")).backgroundColor,
          })),
        };
      });
      assert.equal(colored.preset, "gs");
      assert.equal(colored.accent, "emerald");
      assert.equal(colored.fills.length, 2);
      assert.ok(colored.fills.every(s => s.bot === s.legend && s.bot !== s.parent), "colored accent must not obscure Bot share");
      console.log(theme + " 390: neutral Bot share with emerald accent");
      const adminLink = page.getByRole("link", { name: "未配置管理员" });
      assert.equal(await adminLink.getAttribute("href"), "/pallas/instances?admins=10001");
      await adminLink.focus();
      await page.keyboard.press("Enter");
      const adminSection = page.getByRole("group", { name: "管理员 QQ" });
      await adminSection.waitFor();
      assert.ok(await adminSection.evaluate(el => el === document.activeElement));
      await page.keyboard.press("Escape");
      await adminSection.waitFor({ state: "hidden" });
      // Bot configuration uses a single pane scroller with pinned tabs and actions.
      for (const [width, height] of [[320, 700], [390, 844], [844, 390], [768, 844], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        await page.goto(origin + "/pallas/instances?admins=10001", { waitUntil: "domcontentloaded" });
        const dialog = page.getByRole("dialog");
        await dialog.waitFor();
        await dialog.getByRole("group", { name: "管理员 QQ" }).waitFor();
        assert.ok(await dialog.getByRole("group", { name: "管理员 QQ" }).evaluate(el => el === document.activeElement));
        const measure = async () => dialog.evaluate(el => {
          const d = el.getBoundingClientRect();
          const tabs = el.querySelector('[role="tablist"]').getBoundingClientRect();
          const head = el.querySelector(".bot-config-dialog__head").getBoundingClientRect();
          const foot = el.querySelector(".bot-config-dialog__foot").getBoundingClientRect();
          const body = el.querySelector(".bot-config-dialog__bd");
          return { left: d.left, right: d.right, top: d.top, bottom: d.bottom, head: head.top, tabs: tabs.top,
            foot: foot.top, bodyHeight: body.clientHeight, bodyScroll: body.scrollHeight,
            overflow: body.scrollWidth - body.clientWidth };
        });
        const basic = await measure();
        assert.ok(basic.left >= -1 && basic.right <= width + 1 && basic.top >= -1 && basic.bottom <= height + 1 && basic.overflow <= 1,
          "Bot settings modal fits viewport: " + JSON.stringify(basic));
        if (process.env.UI_TEST_BOT_CONFIG_SHOTS && (width === 390 || width === 1440)) await page.screenshot({ path: `/tmp/bot-config-${theme}-${width}-basic.png` });
        await dialog.getByRole("tab", { name: "账号人格" }).click();
        await dialog.getByRole("slider", { name: "活力" }).waitFor();
        assert.equal(await dialog.locator('input[type="range"]:disabled').count(), 4);
        const before = await measure();
        assert.ok(Math.abs(basic.head - before.head) <= 1 && Math.abs(basic.tabs - before.tabs) <= 1 && Math.abs(basic.foot - before.foot) <= 1, "Tab changes must not jump the dialog");
        assert.ok(before.bodyScroll > before.bodyHeight && before.bodyHeight > 50 && before.overflow <= 1,
          "Only the form content scrolls: " + JSON.stringify(before));
        await dialog.locator(".bot-config-dialog__bd").evaluate(el => { el.scrollTop = el.scrollHeight; });
        const after = await measure();
        for (const key of ["head", "tabs", "foot"]) assert.ok(Math.abs(before[key] - after[key]) <= 1, key + " must stay pinned");
        await dialog.locator(".bot-config-dialog__bd").evaluate(el => { el.scrollTop = 0; });
        await dialog.getByRole("button", { name: "手动调整" }).click();
        assert.equal(await dialog.locator('input[type="range"]:disabled').count(), 2);
        await dialog.getByRole("button", { name: "恢复自动" }).click();
        assert.equal(await dialog.locator('input[type="range"]:disabled').count(), 4);
        if (process.env.UI_TEST_BOT_CONFIG_SHOTS && (width === 390 || width === 1440)) await page.screenshot({ path: `/tmp/bot-config-${theme}-${width}-persona.png` });
        await dialog.getByRole("tab", { name: "插件" }).click();
        await dialog.getByText("禁用插件", { exact: true }).waitFor();
        if (process.env.UI_TEST_BOT_CONFIG_SHOTS && width === 390) await page.screenshot({ path: `/tmp/bot-config-${theme}-${width}-plugins.png` });
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
        console.log(`Bot configuration ${theme} ${width}x${height}: pinned, automatic, manual, reset, tabs`);
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(saved => localStorage.setItem("pallas_console_prefs_v1", saved), savedHomePrefs);
      await page.goto(origin + "/pallas/charts", { waitUntil: "domcontentloaded" });
      await page.getByRole("heading", { name: "数据看板" }).waitFor();
      // Real keyboard toggles: one persistent button; no width animation or wrapped labels.
      for (const layout of ["docked", "floating", "line"]) {
        await page.setViewportSize({ width: 1280, height: 720 });
        await page.emulateMedia({ reducedMotion: "no-preference" });
        await page.evaluate(layout => {
          const key = "pallas_console_prefs_v1";
          const prefs = JSON.parse(localStorage.getItem(key));
          localStorage.setItem(key, JSON.stringify({ ...prefs, sidebarLayout: layout, sidebarCollapsed: false, motionPreference: "standard" }));
        }, layout);
        await page.reload({ waitUntil: "domcontentloaded" });
        const toggle = page.getByRole("button", { name: "收起侧边栏" });
        await toggle.waitFor();
        await page.getByRole("heading", { name: "数据看板" }).waitFor();
        await toggle.focus();
        await toggle.evaluate(el => { window.__toggle = el; });
        const snapshot = () => page.evaluate(() => {
          const shell = document.querySelector(".shell");
          const toggle = document.querySelector(".shell__brand-collapse");
          const view = document.querySelector(".shell__main-inner");
          const sidebar = document.querySelector(".shell__sidebar");
          const labels = [...sidebar.querySelectorAll(".shell__nav-label-text")].filter(el => el.getBoundingClientRect().width > 0);
          return {
            expanded: toggle.getAttribute("aria-expanded"),
            focused: document.activeElement === toggle && window.__toggle === toggle,
            toggleHeight: toggle.getBoundingClientRect().height,
            mainWidth: view.getBoundingClientRect().width,
            mainLeft: view.getBoundingClientRect().left,
            sidebarRight: sidebar.getBoundingClientRect().right,
            widthTransition: getComputedStyle(shell).transitionProperty.includes("grid-template-columns"),
            wrappedLabels: labels.filter(el => getComputedStyle(el).whiteSpace !== "nowrap").length,
            overflow: document.documentElement.scrollWidth - innerWidth,
          };
        });
        const initial = await snapshot();
        const activeLink = page.locator("#desktop-sidebar-navigation").getByRole("link", { name: "数据看板" });
        const box = await activeLink.boundingBox();
        await activeLink.hover();
        const hovered = await activeLink.boundingBox();
        assert.ok(Math.abs(box.x - hovered.x) <= 1 && Math.abs(box.y - hovered.y) <= 1 &&
          Math.abs(box.width - hovered.width) <= 1 && Math.abs(box.height - hovered.height) <= 1, layout + " hover changed nav geometry");
        await toggle.focus();
        for (let i = 0; i < 10; i++) {
          await page.keyboard.press("Enter");
          const frame = await snapshot();
          assert.ok(frame.focused && frame.expanded === String(i % 2 === 1), layout + " lost keyboard focus " + JSON.stringify(frame));
          assert.equal(frame.toggleHeight, initial.toggleHeight, layout + " toggle height shifted");
          assert.ok(!frame.widthTransition && !frame.wrappedLabels && frame.overflow <= 1 && frame.mainLeft + 1 >= frame.sidebarRight, layout + " shell layout " + JSON.stringify(frame));
        }
        await page.keyboard.press("Enter");
        const railNav = page.locator("#desktop-sidebar-navigation");
        const charts = railNav.getByRole("link", { name: "数据看板" });
        const notice = railNav.getByRole("link", { name: /^数据库（/ });
        assert.ok(await notice.locator(".shell__nav-notice-dot").isVisible(), layout + " unread notice disappeared");
        await charts.focus();
        await page.getByRole("tooltip").filter({ hasText: "数据看板" }).waitFor({ state: "attached" });
        await page.keyboard.press("Escape");
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.getByRole("button", { name: "展开侧边栏" }).waitFor();
        assert.equal(await page.evaluate(() => window.__firstSidebarCollapsed), true, layout + " first frame restored wrong sidebar state");
        await page.setViewportSize({ width: 390, height: 844 });
        await page.getByRole("navigation", { name: "底部导航" }).waitFor();
        await page.setViewportSize({ width: 1280, height: 720 });
        await page.getByRole("button", { name: "展开侧边栏" }).waitFor();
        await page.getByRole("button", { name: "展开侧边栏" }).click();
        console.log(theme + " " + layout + ": ten keyboard folds, stable focus, tooltip, initial state, mobile/desktop restore");
      }
      // Representative dense log workspace and configuration form at the short desktop size.
      for (const [route, heading] of [["logs", "运行日志"], ["preferences", "偏好与密钥"]]) {
        for (const width of [1440, 1280, 1024, 390]) {
          await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
          await page.goto(origin + "/pallas/" + route, { waitUntil: "domcontentloaded" });
          await page.getByRole("heading", { name: heading, exact: true }).waitFor();
          const dimensions = await page.evaluate(() => {
            const main = document.querySelector(".shell__main-inner");
            return { doc: document.documentElement.scrollWidth - innerWidth, width: main.clientWidth, height: main.clientHeight };
          });
          assert.ok(dimensions.doc <= 1 && dimensions.width > 0 && dimensions.height > 0, route + " shell clipped: " + JSON.stringify(dimensions));
          console.log(theme + " " + route + " " + width + "px: usable main viewport");
        }
      }
      // Restore the original test settings.
      await page.evaluate(() => {
        const key = "pallas_console_prefs_v1";
        const prefs = JSON.parse(localStorage.getItem(key));
        localStorage.setItem(key, JSON.stringify({ ...prefs, sidebarLayout: "docked", sidebarCollapsed: false, motionPreference: "off" }));
      });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(origin + "/pallas/charts", { waitUntil: "domcontentloaded" });
      await page.getByRole("heading", { name: "数据看板" }).waitFor();
      // The mobile observation shortcut and Tasks must stay distinct.
      await page.setViewportSize({ width: 390, height: 844 });
      const nav = page.getByRole("navigation", { name: "底部导航" });
      const observation = nav.getByRole("link", { name: "AI 观测" });
      const tasks = nav.getByRole("link", { name: "任务" });
      await observation.click();
      await page.waitForURL(origin + "/pallas/ai/overview");
      await nav.locator('[aria-current="page"]').filter({ hasText: "AI 观测" }).waitFor();
      assert.equal(await observation.getAttribute("aria-current"), "page");
      assert.equal(await tasks.getAttribute("aria-current"), null);
      await tasks.click();
      await page.waitForURL(origin + "/pallas/tasks");
      await nav.locator('[aria-current="page"]').filter({ hasText: "任务" }).waitFor();
      assert.equal(await tasks.getAttribute("aria-current"), "page");
      assert.equal(await observation.getAttribute("aria-current"), null);
      await nav.getByRole("button", { name: "更多" }).click();
      const aiDrawer = page.getByRole("dialog", { name: "主导航" });
      await aiDrawer.getByRole("link", { name: "运行日志" }).click();
      await page.waitForURL(origin + "/pallas/logs");
      await nav.locator('[aria-current="location"]').filter({ hasText: "更多" }).waitFor();
      assert.equal(await nav.getByRole("button", { name: "更多" }).getAttribute("aria-current"), "location");
      console.log(theme + ": observation, tasks and logs navigation");
      // Copy works on narrow/wide layouts without pinning and preserves the full
      // filtered snapshot (including offscreen rows and multiline traces).
      const trace = "WebUI 更新失败：fixture" + "\n  File trace.py".repeat(35) + "\nResponseNotRead: full traceback";
      logCopyFixture = {
        ...fixtures["/logs"],
        entries: [
          { id: 41, time: new Date((now - 5) * 1000).toISOString(), level: "error", scope: "hub/update_api", message: trace },
          { id: 42, time: new Date(now * 1000).toISOString(), level: "info", scope: "hub/update_api", message: "WebUI 更新失败：fixture second" },
          { id: 43, time: new Date(now * 1000).toISOString(), level: "info", scope: "hub", message: "unrelated current log" },
        ],
        lines: ["[hub] 2026-12-23 12:00:01 matching raw line", "[hub] 2026-12-23 12:00:02 matching raw line 2", "[hub] 2026-12-23 12:00:03 excluded raw line"],
      };
      for (const [width, height] of [[320, 700], [390, 844], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        await page.goto(origin + `/pallas/logs?diagnostic=webui&at=${now}`, { waitUntil: "domcontentloaded" });
        const copy = page.getByRole("button", { name: "复制当前筛选日志" });
        await copy.waitFor();
        await page.getByText("WebUI 更新相关日志").waitFor();
        await page.getByText("WebUI 更新失败：fixture second").waitFor();
        const actions = await copy.locator("..").evaluate(el => [...el.children].map(child => {
          const box = child.getBoundingClientRect();
          return { left: box.left, right: box.right, top: box.top, height: box.height, overflow: child.scrollWidth - child.clientWidth };
        }));
        assert.equal(actions.length, 4);
        assert.ok(actions.every(box => box.left >= 0 && box.right <= width + 1 && box.overflow <= 2 && Math.abs(box.height - actions[0].height) <= 1), "log toolbar fits: " + JSON.stringify(actions));
        assert.ok(await page.locator(".logs-page__scroll").evaluate(el => el.scrollWidth <= el.clientWidth + 1));
        const rowCopy = page.getByRole("button", { name: "复制此条日志" });
        assert.equal(await rowCopy.count(), 2);
        // Simulate a browser without the asynchronous Clipboard API; observe the
        // selection passed to the native fallback from a real user action.
        await page.evaluate(() => {
          Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
          document.execCommand = command => {
            if (command !== "copy") return false;
            const input = document.activeElement;
            window.__copiedLog = input.value.slice(input.selectionStart, input.selectionEnd);
            return !window.__denyLogCopy;
          };
        });
        await copy.click();
        const copied = await page.evaluate(() => window.__copiedLog);
        assert.ok(copied.includes(trace) && copied.includes("fixture second") && !copied.includes("unrelated current log"), "full filtered log snapshot copied");
        if (process.env.UI_TEST_SCREENSHOT_DIR && width === 390) {
          await page.screenshot({ path: path.join(process.env.UI_TEST_SCREENSHOT_DIR, `logs-copy-${theme}-390.png`) });
        }
        await rowCopy.first().click();
        assert.ok((await page.evaluate(() => window.__copiedLog)).includes(trace), "single trace copied completely");
        assert.equal(await page.locator(".log-virtual-feed__detail").count(), 0, "row copy does not pin");
        await page.evaluate(() => { window.__denyLogCopy = true; });
        await copy.click();
        await page.locator(".console-toast__msg").getByText("复制日志失败，可使用导出", { exact: true }).waitFor();
        assert.equal(await page.locator("textarea[readonly]").count(), 0, "fallback removes temporary control after rejection");
        await page.getByRole("link", { name: "退出诊断筛选" }).click();
        await page.getByRole("combobox", { name: "日志视图" }).click();
        await page.getByRole("option", { name: "原始行" }).click();
        await page.getByRole("searchbox", { name: "搜索日志" }).fill("matching raw line");
        await page.evaluate(() => { window.__denyLogCopy = false; });
        await copy.click();
        const raw = await page.evaluate(() => window.__copiedLog);
        assert.ok(raw.includes("matching raw line\n") && raw.includes("matching raw line 2") && !raw.includes("excluded"));
        console.log(`${theme} log copy ${width}px: trace, filtered raw lines, failure and layout passed`);
      }
      logCopyFixture = undefined;
      // The optional first update-page font offer never starts a download without consent.
      simulateMissingFont = true;
      fontDownload = { status: "idle", received: 0, percent: null, download_bytes_estimate: 15_000_000 };
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(origin + "/pallas/update", { waitUntil: "domcontentloaded" });
      const offer = page.getByRole("dialog", { name: "安装 MiSans 字体" });
      await offer.waitFor({ timeout: 5000 });
      await offer.getByText("约 15 MB").waitFor();
      assert.ok(await offer.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "font consent overflows mobile");
      assert.equal(fontInstallRequests, 0);
      if (process.env.UI_TEST_SCREENSHOT_DIR && theme === "light") {
        await page.screenshot({ path: path.join(process.env.UI_TEST_SCREENSHOT_DIR, "misans-update-mobile.png") });
      }
      await offer.getByRole("button", { name: "暂不下载" }).click();
      await offer.waitFor({ state: "hidden" });
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.getByRole("heading", { name: "更新", exact: true }).waitFor();
      assert.equal(await offer.count(), 0);
      assert.equal(fontInstallRequests, 0);
      await page.evaluate(() => {
        const key = "pallas.navigation-notice.revisions";
        const revisions = JSON.parse(localStorage.getItem(key) || "{}");
        delete revisions["update/misans"];
        localStorage.setItem(key, JSON.stringify(revisions));
      });
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.reload({ waitUntil: "domcontentloaded" });
      await offer.waitFor({ timeout: 5000 });
      if (process.env.UI_TEST_SCREENSHOT_DIR && theme === "light") {
        await page.screenshot({ path: path.join(process.env.UI_TEST_SCREENSHOT_DIR, "misans-update-desktop.png") });
      }
      await offer.getByRole("button", { name: "同意并后台下载" }).click();
      await offer.waitFor({ state: "hidden" });
      await page.locator(".console-toast__msg").getByText("字体将在后台下载，可继续更新控制台").waitFor();
      assert.equal(fontInstallRequests, 1);
      simulateMissingFont = false;
      fontDownload = { status: "ready", received: 0, percent: 100 };
      console.log(theme + ": optional font consent, skip and independent background download");
      // Version cards must retain equal columns and centered labels/values,
      // including the truncated version button on a narrow screen.
      for (const width of [320, 390, 768, 1024, 1280, 1440]) {
        await page.setViewportSize({ width, height: width === 768 ? 390 : width === 1280 ? 720 : 844 });
        await page.goto(origin + "/pallas/update", { waitUntil: "domcontentloaded" });
        const pair = page.locator("#console-update-webui .update-page__release-summary");
        const triple = page.locator("#console-update-bot .update-page__release-summary--triple");
        await pair.getByText("dev-c1324ad").waitFor();
        await page.getByTitle("发布源：GitHub、ghproxy-net").waitFor();
        for (const id of ["console-update-webui", "console-update-bot"]) {
          const card = page.locator("#" + id);
          const title = card.locator(".panel__title");
          const meta = card.locator(".update-page__panel-hd-meta");
          await meta.waitFor();
          const [titleBox, metaBox] = await Promise.all([title.boundingBox(), meta.boundingBox()]);
          assert.ok(titleBox && metaBox && Math.abs(titleBox.x - metaBox.x) <= 1, id + " title metadata left aligned");
          assert.equal(await meta.evaluate(el => getComputedStyle(el).paddingInlineStart), "0px");
        }
        const masthead = page.locator(".update-page .page-masthead");
        await masthead.getByText("上次成功检查", { exact: false }).waitFor();
        assert.ok(await masthead.evaluate(node => node.scrollWidth <= node.clientWidth + 1), "update metadata fits viewport");
        await page.getByRole("button", { name: "查看 版本操作 说明" }).waitFor();
        assert.equal(await page.getByText("强制操作可能丢失本地改动", { exact: true }).count(), 0);
        assert.ok(await page.locator(".bot-git-panel__history-head").evaluate(el => {
          const head = el.getBoundingClientRect();
          const [meta, tools] = [...el.children].map(child => child.getBoundingClientRect());
          return el.scrollWidth <= el.clientWidth + 1 &&
            (tools.top >= meta.bottom ? Math.abs(tools.left - head.left) <= 1 : tools.left - meta.right <= 10);
        }), "history tools follow metadata or wrap to the left");
        await page.getByRole("button", { name: "显示强制操作" }).click();
        await page.getByText("强制操作可能丢失本地改动", { exact: true }).waitFor();
        await page.getByRole("button", { name: "隐藏强制操作" }).click();
        const historyToggle = page.getByText("更新历史", { exact: true });
        await historyToggle.click();
        const jobs = page.getByRole("list", { name: "最近更新记录" });
        await jobs.getByText("Bot · 版本不符").waitFor();
        assert.ok(await jobs.evaluate(el => el.scrollWidth <= el.clientWidth + 1), `update history overflow at ${width}px`);
        await historyToggle.click();
        const version = triple.getByRole("button", { name: "查看完整Bot 启动版本" });
        await version.waitFor();
        for (const [card, count] of [[pair, 2], [triple, 3]]) {
          const cells = await card.evaluate(el => [...el.children].map(cell => {
            const rect = cell.getBoundingClientRect();
            return {
              width: rect.width, top: rect.top,
              alignments: [...cell.querySelectorAll("dt, dd, button")].map(node => getComputedStyle(node).textAlign),
            };
          }));
          assert.equal(cells.length, count);
          assert.ok(cells.every(cell => Math.abs(cell.width - cells[0].width) <= 1 &&
            Math.abs(cell.top - cells[0].top) <= 1 && cell.alignments.every(align => align === "center")),
          `version summary alignment at ${width}px: ${JSON.stringify(cells)}`);
        }
        await version.click();
        const fullVersion = page.getByRole("dialog", { name: "Bot 启动版本" });
        await fullVersion.getByText(health.pallas_bot).waitFor();
        await page.keyboard.press("Escape");
        await fullVersion.waitFor({ state: "hidden" });
        const history = page.getByRole("list", { name: "提交历史" });
        await history.getByText("abcdef0").waitFor();
        const toolbar = page.locator(".bot-git-panel__toolbar");
        const selects = await toolbar.getByRole("combobox").evaluateAll(nodes => nodes.map(node => {
          const box = node.getBoundingClientRect();
          return { top: box.top, height: box.height, right: box.right, left: box.left };
        }));
        const box = await toolbar.boundingBox();
        assert.equal(selects.length, 3);
        assert.ok(selects.every(item => Math.abs(item.top - selects[0].top) <= 1 && item.height > 30 &&
          item.left >= box.x - 1 && item.right <= box.x + box.width + 1), `history controls at ${width}px: ${JSON.stringify(selects)}`);
        await history.getByRole("button", { name: "更新并重启" }).waitFor();
        const dates = await history.locator(".bot-git-panel__timeline-row").evaluateAll(rows => rows.map(row => {
          const ref = row.querySelector(".bot-git-panel__timeline-meta code").getBoundingClientRect();
          const date = row.querySelector(".bot-git-panel__date").getBoundingClientRect();
          const bounds = row.getBoundingClientRect();
          return { gap: date.left - ref.right, sameLine: Math.abs(date.top + date.height / 2 - ref.top - ref.height / 2) <= 2,
            contained: date.right <= bounds.right + 1 };
        }));
        assert.ok(dates.length >= 2 && dates.every(date => date.contained &&
          (!date.sameLine || (date.gap >= 0 && date.gap <= 12))),
          `history times stay next to ref at ${width}px: ${JSON.stringify(dates)}`);

        const toggle = page.getByRole("button", { name: "查看全部 3 条版本记录" });
        await toggle.click();
        await history.getByRole("button", { name: "回退到此" }).waitFor();
        const collapse = page.getByRole("button", { name: "收起版本历史" });
        await collapse.hover();
        await page.waitForFunction(node => getComputedStyle(node).backgroundColor === "rgba(0, 0, 0, 0)", await collapse.elementHandle());
        assert.ok(await collapse.evaluate(node => node.compareDocumentPosition(document.querySelector(".bot-git-panel__timeline")) & Node.DOCUMENT_POSITION_FOLLOWING));
        await collapse.click();
        console.log(`update ${theme}/${surfaceStyle} ${width}px: centered versions, equal columns, full version accessible`);
        await page.getByRole("button", { name: "网络与镜像" }).click();
        const tokenSettings = page.getByRole("region", { name: "GitHub 令牌配置" });
        await tokenSettings.getByText("已配置", { exact: true }).waitFor();
        await tokenSettings.getByRole("button", { name: /GitHub 令牌/ }).click();
        const tokenInput = tokenSettings.getByLabel("GitHub 访问令牌");
        assert.equal(await tokenInput.inputValue(), "", "saved token must not be prefilled");
        const tokenEye = tokenSettings.getByRole("button", { name: "显示内容" });
        const [inputBox, eyeBox] = await Promise.all([tokenInput.boundingBox(), tokenEye.boundingBox()]);
        assert.ok(inputBox && eyeBox && Math.abs(inputBox.y + inputBox.height / 2 - eyeBox.y - eyeBox.height / 2) <= 1, "GitHub token reveal button vertically centered");
        assert.ok(eyeBox.x + eyeBox.width <= inputBox.x + inputBox.width + 1, "GitHub token reveal button contained");
        assert.ok(await tokenSettings.evaluate(el => el.scrollWidth - el.clientWidth <= 1), "GitHub token settings do not overflow");
        await tokenEye.click();
        assert.equal(await tokenInput.getAttribute("type"), "text");
        await page.keyboard.press("Escape");
        await page.locator(".git-mirror-dialog").waitFor({ state: "hidden" });
        console.log(`update ${theme}/${surfaceStyle} ${width}px: centered versions, GitHub token editing and reveal alignment`);
      }
      // Verify the actual list and detail entry points in both the compact and desktop workspaces.
      if (theme === "light") {
        for (const width of [390, 1024, 1280, 1440]) {
          await page.setViewportSize({ width, height: width === 390 ? 844 : 720 });
          const tasksUrl = origin + "/pallas/ai/tasks?tab=media";
          await page.goto(tasksUrl, { waitUntil: "domcontentloaded" });
          const list = page.getByRole("list", { name: "媒体任务列表" });
          const listLink = list.getByRole("link", { name: "查看报错日志" });
          await listLink.waitFor();
          for (const scope of ["bot", "group", "user"]) {
            const tag = list.locator(`[data-task-scope="${scope}"]`).first();
            assert.ok(await tag.locator("svg").isVisible() && (await tag.boundingBox()).height >= 24, `media ${scope} tag`);
          }
          assert.ok(await list.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "media metadata fits");
          await assertTaskRecordColumns(list, width);
          assert.ok((await list.locator(".task-record-diagnostics").first().textContent()).includes("画画"));
          assert.ok((await list.locator(".task-record-diagnostics").first().textContent()).includes("原因："));
          // Hold a real refresh request and verify that existing rows remain stationary.
          if (width === 1280) {
            const y = (await list.boundingBox()).y;
            const refresh = page.getByRole("button", { name: "刷新", exact: true });
            const idleButton = await refresh.boundingBox();
            holdMediaRefresh = true;
            mediaRefreshStarted = false;
            try {
              await refresh.click();
              for (let i = 0; !mediaRefreshStarted && i < 50; i++) await new Promise(resolve => setTimeout(resolve, 50));
              assert.ok(mediaRefreshStarted, "media refresh request did not start");
              assert.ok(await list.isVisible(), "refresh hid existing list");
              const busyButton = await refresh.boundingBox();
              assert.ok(Math.abs(idleButton.width - busyButton.width) <= 1 && Math.abs(idleButton.height - busyButton.height) <= 1, "refresh button resized");
              assert.ok(Math.abs((await list.boundingBox()).y - y) <= 1, "refresh shifted existing rows");
            } finally {
              holdMediaRefresh = false;
              releaseMediaRefresh?.();
            }
            console.log("media task 1280px: pending refresh retains existing rows and position");
          }
          assert.ok((await listLink.boundingBox()).height >= 36, "failure link touch height");
          await listLink.click();
          await page.getByRole("heading", { name: "日志报错" }).waitFor();
          assert.equal(await page.getByRole("searchbox", { name: "搜索报错" }).inputValue(), failedDraw.request_id);
          await page.getByText("匹配 1 条 · 本次显示 1 条（最多 120 条）").waitFor();
          await page.getByRole("link", { name: "返回任务" }).click();
          await list.waitFor();
          await page.getByRole("button", { name: "查看详情：画画 生成图片" }).click();
          const detail = page.getByRole("region", { name: "任务详情" });
          await detail.getByText("测试绘图需求：白色山茶花").waitFor();
          await detail.getByAltText("参考图 2 · 庄方宜").waitFor();
          await detail.getByText("耗时 5.0 秒", { exact: true }).waitFor();
          assert.ok(await page.getByRole("searchbox", { name: "搜索任务" }).isVisible(), "media search retained in detail");
          await assertPinnedDetailHeader(page, detail);
          const overflow = await detail.evaluate(el => el.scrollWidth - el.clientWidth);
          assert.ok(overflow <= 1, `media task detail overflow at ${width}`);
          const split = await detail.evaluate(el => {
            const workspace = el.parentElement;
            const nav = workspace.querySelector(".ai-task-detail-navigation");
            return { available: workspace.clientWidth, width: el.getBoundingClientRect().width,
              navVisible: !!nav && getComputedStyle(nav).display !== "none", border: parseFloat(getComputedStyle(el).borderLeftWidth) };
          });
          if (split.available >= 900) {
            assert.ok(split.navVisible && split.width >= 559, "split detail squeezed: " + JSON.stringify(split));
          } else {
            assert.ok(!split.navVisible && split.width >= split.available - 1 && split.border === 0, "compact detail must use available width: " + JSON.stringify(split));
          }
          console.log("detail " + width + "px: " + JSON.stringify(split));
          await detail.getByRole("link", { name: "查看报错日志" }).click();
          await page.getByRole("heading", { name: "日志报错" }).waitFor();
          assert.equal(await page.getByRole("searchbox", { name: "搜索报错" }).inputValue(), failedDraw.request_id);
          await page.getByRole("button", { name: "清除搜索" }).click();
          assert.equal(await page.getByRole("searchbox", { name: "搜索报错" }).inputValue(), "");
          await page.getByRole("link", { name: "返回任务" }).click();
          await page.getByRole("region", { name: "任务详情" }).getByText("测试绘图需求：白色山茶花").waitFor();
          await page.getByRole("region", { name: "任务详情" }).getByRole("link", { name: "最近运行日志" }).click();
          await page.getByRole("heading", { name: "运行日志" }).waitFor();
          const archiveLookup = page.getByRole("link", { name: "查找报错归档" });
          await archiveLookup.waitFor();
          await archiveLookup.click();
          await page.getByRole("heading", { name: "日志报错" }).waitFor();
          assert.equal(await page.getByRole("searchbox", { name: "搜索报错" }).inputValue(), failedDraw.request_id);
          await page.getByRole("link", { name: "返回任务" }).click();
          await page.getByRole("region", { name: "任务详情" }).getByText("测试绘图需求：白色山茶花").waitFor();
          console.log(`media task ${width}px: content rejection -> persistent errors, runtime empty recovery, same task return`);
        }
      }
      for (const route of ["settings", "repeater?tab=config"]) {
        await page.goto(origin + "/pallas/" + route, { waitUntil: "domcontentloaded" });
        const editor = page.locator(".config-editor");
        await editor.getByRole("button", { name: "保存配置" }).waitFor();
        if (route === "settings") {
          const search = editor.getByLabel("搜索配置项", { exact: true });
          await search.fill("邮件服务器");
          await editor.getByRole("textbox", { name: "邮件服务器" }).waitFor();
          await search.fill("");
        } else {
          assert.equal(await editor.getByRole("spinbutton", { name: "追加表情包概率" }).inputValue(), "12");
          await editor.getByRole("button", { name: "适中", pressed: true }).waitFor();
        }
        for (const [width, height] of sizes) {
          await page.setViewportSize({ width, height });
          const toolbar = editor.locator(".config-editor-tools");
          const search = toolbar.getByRole("searchbox", { name: "搜索配置项" });
          const section = toolbar.getByRole("combobox", { name: "切换配置分区" });
          const save = toolbar.getByRole("button", { name: "保存配置" });
          await section.waitFor();
          const [searchBox, sectionBox, saveBox] = await Promise.all([search.boundingBox(), section.boundingBox(), save.boundingBox()]);
          assert.ok(searchBox && sectionBox && saveBox, route + " configuration controls visible");
          assert.ok(Math.abs(sectionBox.y - saveBox.y) < 3, route + " section and save align");
          if (width <= 560) assert.ok(searchBox.y < sectionBox.y, route + " narrow search occupies first row");
          const overflow = await editor.evaluate(el => el.scrollWidth - el.clientWidth);
          assert.ok(overflow <= 1, `${route} ${width}px overflow ${overflow}`);
          assert.equal(await editor.locator(".plugin-config-group-card").count(), 0, route + " flat form sections");
          assert.equal(await editor.locator("[data-config-fields-card]").count(), 1, route + " one configuration surface");
          const heading = editor.locator(".config-section-heading__label").first();
          await heading.waitFor();
          const background = await heading.evaluate(el => getComputedStyle(el).backgroundColor);
          assert.equal(background, "rgba(0, 0, 0, 0)", "section heading has no background block");
          const descriptions = await editor.locator(".config-section-heading > p:visible").all();
          if (route.startsWith("repeater")) assert.ok(descriptions.length > 0, "repeater includes section descriptions");
          for (const description of descriptions) {
            const alignment = await description.evaluate(el => ({
              padding: getComputedStyle(el).paddingInlineStart,
              offset: el.getBoundingClientRect().left - el.parentElement.querySelector(".config-section-heading__label").getBoundingClientRect().left,
            }));
            assert.ok(alignment.padding === "0px" && Math.abs(alignment.offset) <= 1, "section description starts at heading edge");
          }
        }
        console.log(theme + " " + route + ": configuration toolbar, flat chapter headers fit all tested widths");
      }
      // Exercise the actual plugin-list dialog with mixed scalar and complex fields.
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(origin + "/pallas/plugins", { waitUntil: "domcontentloaded" });
      const pluginCard = page.locator(".plugin-manage-row").filter({ hasText: "模拟插件配置" });
      const pluginHeading = pluginCard.getByRole("heading", { name: "模拟插件配置" });
      await pluginHeading.waitFor();
      for (const width of [1280, 320, 390]) {
        await page.setViewportSize({ width, height: 844 });
        await page.evaluate(() => document.fonts.ready);
        assert.ok(await pluginHeading.evaluate(el => el.scrollWidth <= el.clientWidth + 1),
          theme + " " + width + ": plugin name clipped by actions or metadata");
        assert.ok(await pluginCard.evaluate(el => el.scrollWidth <= el.clientWidth + 1),
          theme + " " + width + ": plugin actions overflow");
      }
      // Drive Chromium's native composition sequence, not repeated ordinary key presses.
      const pluginSearch = page.getByRole("searchbox", { name: "搜索插件" });
      await pluginSearch.focus();
      const ime = await context.newCDPSession(page);
      for (const text of ["mo", "moni"]) {
        await ime.send("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length });
        assert.equal(await pluginSearch.inputValue(), text, "IME preedit must not duplicate");
        assert.equal(new URL(page.url()).searchParams.get("q"), null, "IME preedit must not update URL");
        assert.ok(await pluginCard.isVisible(), "IME preedit must not filter the list");
      }
      await ime.send("Input.insertText", { text: "模拟" });
      await page.waitForURL(url => url.searchParams.get("q") === "模拟");
      assert.equal(await pluginSearch.inputValue(), "模拟");
      await page.getByRole("button", { name: "清除搜索" }).click();
      await page.waitForURL(url => !url.searchParams.has("q"));
      assert.equal(await pluginSearch.inputValue(), "");
      assert.ok(await pluginSearch.evaluate(el => el === document.activeElement));
      await ime.detach();
      console.log(theme + " plugin search: native IME preedit/commit/clear verified");
      await pluginCard.getByRole("heading", { name: "模拟插件配置" }).click();
      const dialog = page.getByRole("dialog", { name: "模拟插件配置" });
      await dialog.waitFor();
      const priority = dialog.getByRole("spinbutton", { name: "指令优先级" });
      await priority.waitFor();
      for (const width of theme === "light" ? [320, 360, 390, 402, 560, 768, 1024, 1440] : [320, 390, 402]) {
        await page.setViewportSize({ width, height: 844 });
        const layout = await dialog.evaluate(el => {
          const grids = [...el.querySelectorAll(".plugin-config-form-grid--adaptive-mobile")];
          return {
            overflow: el.querySelector(".plugin-config-dialog__bd").scrollWidth - el.querySelector(".plugin-config-dialog__bd").clientWidth,
            grids: grids.map(grid => {
              const rect = grid.getBoundingClientRect();
              return {
                width: rect.width - parseFloat(getComputedStyle(grid).paddingInlineStart) - parseFloat(getComputedStyle(grid).paddingInlineEnd),
                columns: getComputedStyle(grid).gridTemplateColumns.split(" ").length,
                cells: [...grid.children].map(cell => {
                  const box = cell.getBoundingClientRect();
                  return {
                    name: cell.querySelector(".ui-field__label-text")?.textContent,
                    x: box.x, y: box.y, width: box.width, overflow: cell.scrollWidth - cell.clientWidth,
                  };
                }),
              };
            }),
          };
        });
        const label = `plugin config ${theme} ${width}px`;
        assert.equal(layout.grids.length, 2, label);
        assert.ok(layout.overflow <= 1 && layout.grids.every(g => g.cells.every(cell => cell.overflow <= 1)), label + " overflow " + JSON.stringify(layout));
        const [limits, service] = layout.grids;
        const sameRow = (a, b) => Math.abs(a.y - b.y) <= 1 && a.x < b.x;
        if (width >= 360 && width <= 560 && limits.width >= 268) {
          assert.equal(limits.columns, 2, label);
          assert.ok(sameRow(limits.cells[0], limits.cells[1]) && sameRow(limits.cells[2], limits.cells[3]) && sameRow(limits.cells[4], limits.cells[5]), label + " compact fields not paired " + JSON.stringify(limits));
          assert.ok(sameRow(service.cells[0], service.cells[1]), label + " short selects not paired");
          for (const cell of service.cells.slice(2)) assert.ok(Math.abs(cell.width - service.width) <= 1, label + " wide field squeezed " + JSON.stringify(cell));
        } else if (width <= 560) {
          assert.equal(limits.columns, 1, label);
          assert.ok(limits.cells.every(cell => Math.abs(cell.width - limits.width) <= 1), label);
        } else {
          assert.ok(limits.columns >= 2, label + " desktop grid lost columns");
        }
        const [secretBox, revealBox] = await Promise.all([
          dialog.getByLabel("访问密钥", { exact: true }).boundingBox(),
          dialog.getByRole("button", { name: "显示内容" }).boundingBox(),
        ]);
        assert.ok(secretBox && revealBox && Math.abs(secretBox.y + secretBox.height / 2 - revealBox.y - revealBox.height / 2) <= 1, label + " secret reveal aligned");
        assert.ok(revealBox.x + revealBox.width <= secretBox.x + secretBox.width + 1, label + " secret reveal contained");
        await priority.fill("6");
        assert.equal(await priority.inputValue(), "6", label);
        await dialog.getByText("有未保存的修改").waitFor();
        await priority.fill("5");
        await dialog.getByText("没有未保存的修改").waitFor();
        console.log(label + ": " + limits.columns + " columns, no overflow, editing and draft state intact");
      }
      await dialog.getByRole("button", { name: "关闭", exact: true }).click();
      await dialog.waitFor({ state: "hidden" });
      // Storage metrics are independent of old table counts and keep the old Bot fallback usable.
      const dbChecks = theme === "light"
        ? [["sqlite", 320], ["sqlite", 390], ["sqlite", 402], ["sqlite", 1440], ["postgres", 1440], ["mongodb", 390], ["legacy", 390]]
        : [["sqlite", 390], ["postgres", 1024], ["mongodb", 320]];
      for (const [mode, width] of dbChecks) {
        dbMode = mode;
        await page.setViewportSize({ width, height: 844 });
        await page.goto(origin + "/pallas/database?fixture=" + mode + "&width=" + width + "#db-tables", { waitUntil: "domcontentloaded" });
        const summary = page.locator('[aria-label="数据库占用"]');
        await summary.getByText(dbModes[mode].expected, { exact: true }).waitFor();
        const details = width < 768 ? page.getByRole("list", { name: "存储占用明细" }) : page.locator(".database-page__storage-table");
        await details.getByText("message", { exact: true }).waitFor();
        if (mode !== "legacy") {
          await details.getByText("llm_memory_entry", { exact: true }).waitFor();
          if (mode === "sqlite" || mode === "postgres") await details.getByText("66.7%", { exact: true }).waitFor();
        } else {
          assert.equal(await details.getByText("llm_memory_entry", { exact: true }).count(), 0);
        }
        const layout = await details.evaluate(el => ({
          detailOverflow: el.scrollWidth - el.clientWidth,
          pageOverflow: document.querySelector(".page-viewport__body").scrollWidth - document.querySelector(".page-viewport__body").clientWidth,
          docOverflow: document.documentElement.scrollWidth - innerWidth,
        }));
        assert.ok(Object.values(layout).every(v => v <= 1), `db ${mode} ${width}px overflow: ${JSON.stringify(layout)}`);
        console.log(`db ${theme} ${mode} ${width}px: totals, per-object sizes, partial/old Bot fallback, no horizontal overflow`);
      }
      // Legacy panel margins must not double the shared scrolling container's gap.
      for (const width of [320, 390, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        await page.goto(origin + "/pallas/database/backups", { waitUntil: "domcontentloaded" });
        await page.getByText("postgres_fixture", { exact: true }).waitFor();
        const spacing = await page.locator(".database-backups-page__panel").evaluateAll(([directory, history]) => ({
          actual: history.getBoundingClientRect().top - directory.getBoundingClientRect().bottom,
          gap: parseFloat(getComputedStyle(directory.parentElement).rowGap),
          margin: parseFloat(getComputedStyle(directory).marginBottom),
        }));
        assert.equal(spacing.margin, 0, "backup panel has no extra margin");
        assert.ok(Math.abs(spacing.actual - spacing.gap) <= 1, `backup ${theme} ${width}px: ${JSON.stringify(spacing)}`);
        console.log(`backup ${theme} ${width}px: shared card gap ${spacing.gap}px`);
      }
      // Blacklist headers and values share actual column widths, independent of QQ length.
      for (const width of theme === "light" ? [1440, 1280, 1140, 1024, 390, 320] : [1440, 1280, 390]) {
        await page.setViewportSize({ width, height: 844 });
        for (const [route, label] of [["/blacklist", "现行封禁"], ["/blacklist?tab=audit", "黑名单审计"]]) {
          await page.goto(origin + "/pallas" + route, { waitUntil: "domcontentloaded" });
          const table = page.getByRole("table", { name: label });
          await table.getByText("推广广告", { exact: true }).waitFor();
          const geometry = await table.evaluate(el => {
            const rect = node => node.getBoundingClientRect();
            const rows = [...el.tBodies[0].rows];
            const header = [...el.tHead.rows[0].cells];
            return {
              desktop: getComputedStyle(el).display === "table",
              regionWidth: el.closest(".blacklist-table-region").clientWidth,
              tableThreshold: 44 * parseFloat(getComputedStyle(document.documentElement).fontSize),
              headings: header.map(cell => cell.textContent.trim()),
              headerX: header.map(cell => rect(cell).x),
              rowX: rows.map(row => [...row.cells].map(cell => rect(cell).x)),
              widths: rows.map(row => rect(row.cells[0]).width),
              rowDisplay: getComputedStyle(rows[0]).display,
              sticky: getComputedStyle(header[0]).position,
              overflow: el.scrollWidth - el.clientWidth,
              pageOverflow: document.querySelector(".page-viewport__body").scrollWidth - document.querySelector(".page-viewport__body").clientWidth,
            };
          });
          assert.equal(geometry.headings.length, 6, label + " has readable column headings");
          assert.ok(geometry.overflow <= 1 && geometry.pageOverflow <= 1, label + " no horizontal overflow");
          if (width >= 1280 || geometry.regionWidth >= geometry.tableThreshold) {
            assert.ok(geometry.desktop && geometry.sticky === "sticky", label + " keeps the table in usable desktop space");
            assert.ok(geometry.rowX.every(row => row.every((x, i) => Math.abs(x - geometry.headerX[i]) <= 1)), label + " header and rows align");
            assert.ok(geometry.widths.every(w => Math.abs(w - geometry.widths[0]) <= 1), label + " QQ width stable");
          } else if (geometry.regionWidth < geometry.tableThreshold) {
            assert.equal(geometry.rowDisplay, "grid", label + " responsive list");
          }
        }
        console.log(`blacklist ${theme} ${width}px: readable columns and compact narrow rows`);
      }
      // Governance pages share the same masthead, Tabs, toolbar and body spacing; no stacked margins.
      for (const [width, height] of [[1440, 900], [390, 844], [844, 390]]) {
        await page.setViewportSize({ width, height });
        for (const [route, rootSelector, tabName] of [
          ["/blacklist", ".blacklist-page", "黑名单分区"],
          ["/inbound-filter", ".inbound-filter-page", "入站过滤分区"],
        ]) {
          await page.goto(origin + "/pallas" + route, { waitUntil: "domcontentloaded" });
          const root = page.locator(rootSelector);
          await root.getByRole("tablist", { name: tabName }).waitFor();
          if (route === "/blacklist") {
            await root.getByRole("table", { name: "现行封禁" }).waitFor();
          } else {
            await root.getByText("全局消息审查", { exact: true }).waitFor();
          }
          const geometry = await root.evaluate(el => {
            const rect = selector => el.querySelector(selector).getBoundingClientRect();
            const masthead = rect(".page-masthead");
            const tabs = rect('[role="tablist"]');
            const bodyElement = el.querySelector(".page-viewport__body");
            const body = bodyElement.getBoundingClientRect();
            const sharedGap = parseFloat(getComputedStyle(el).getPropertyValue("--console-page-masthead-gap"));
            const leading = el.querySelector(".chrome-tools");
            const toolbar = leading?.getBoundingClientRect();
            const lead = el.querySelector(".page-viewport__body > p")?.getBoundingClientRect();
            const panel = el.querySelector('[role="tabpanel"]:not([hidden])')?.getBoundingClientRect();
            return {
              sharedGap,
              titleInset: masthead.top - el.getBoundingClientRect().top,
              titleToTabs: tabs.top - masthead.bottom,
              tabsToToolbarOrBody: (toolbar ?? body).top - tabs.bottom,
              toolbarToBody: toolbar ? body.top - toolbar.bottom : null,
              leadToPanel: lead && panel ? panel.top - lead.bottom : null,
              overflow: document.documentElement.scrollWidth - innerWidth,
              bodyOverflow: bodyElement.scrollWidth - bodyElement.clientWidth,
            };
          });
          assert.ok(Math.abs(geometry.titleInset) <= 1, route + " page title top alignment");
          for (const gap of [geometry.titleToTabs, geometry.tabsToToolbarOrBody, geometry.toolbarToBody, geometry.leadToPanel]) {
            if (gap != null) assert.ok(Math.abs(gap - geometry.sharedGap) <= 1, `${route} ${width}x${height} gap mismatch: ${JSON.stringify(geometry)}`);
          }
          assert.ok(geometry.overflow <= 1 && geometry.bodyOverflow <= 1, route + " page has horizontal overflow");
          console.log(`governance chrome ${theme} ${width}x${height} ${route}: ${geometry.sharedGap}px shared spacing`);
        }
      }
      // Removed community submissions: old bookmarks still open the four-way workspace.
      for (const width of theme === "light" ? [1440, 390, 320] : [390]) {
        await page.setViewportSize({ width, height: 844 });
        for (const legacy of ["/community-gallery?from=legacy", "/community?from=legacy#community-gallery"]) {
          await page.goto(origin + "/pallas" + legacy, { waitUntil: "domcontentloaded" });
          await page.waitForURL(origin + "/pallas/community?from=legacy#community-deploy");
          const communityNav = page.getByRole("navigation", { name: "统计与语料分区" });
          await communityNav.waitFor();
          const navLinks = communityNav.getByRole("link");
          assert.deepEqual((await navLinks.allTextContents()).map(text => text.trim()), ["全网部署", "多机协同", "语料", "热词"]);
          assert.equal(await communityNav.getByRole("link", { name: "全网部署" }).getAttribute("aria-current"), "page");
          const geometry = await communityNav.evaluate(el => ({
            overflow: el.scrollWidth - el.clientWidth,
            docOverflow: document.documentElement.scrollWidth - window.innerWidth,
            cells: [...el.querySelectorAll("a")].map(link => {
              const box = link.getBoundingClientRect();
              return { top: box.y, width: box.width };
            }),
          }));
          assert.ok(geometry.overflow <= 1 && geometry.docOverflow <= 1, "community navigation overflow: " + JSON.stringify(geometry));
          assert.ok(geometry.cells.every(cell => Math.abs(cell.top - geometry.cells[0].top) <= 1), "community navigation wraps");
          if (width <= 560) {
            assert.ok(geometry.cells.every(cell => Math.abs(cell.width - geometry.cells[0].width) <= 1), "community navigation widths differ");
          }
        }
        console.log(`community workspace ${width}px: old links redirect, four tabs fit, gallery closed`);
      }
      assert.equal(galleryRequests, 0, "closed gallery must not request submissions");
      assert.deepEqual(errors, [], "unexpected browser errors");
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
