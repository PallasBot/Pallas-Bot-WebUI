import type { PluginConfigFieldGroup } from "@/api/pallasTypes";

// The Bot pb_core aggregator delegates this whole area to common-config/message_scrub.
const FIELD_NAMES = new Set([
  "inbound_filter_substrings", "scrub_lexicon_path", "scrub_lexicon_extra",
  "scrub_history_retain", "scrub_history_mark", "scrub_history_ai", "scrub_history_memory", "scrub_history_summary",
  "scrub_review_providers", "scrub_api_url", "inbound_filter_api_url", "inbound_filter_api_key",
  "inbound_filter_api_timeout_sec", "inbound_filter_api_fail_open",
  "scrub_baidu_api_key", "scrub_baidu_secret_key", "scrub_baidu_censor_url",
  "scrub_baidu_strategy_id", "scrub_baidu_block_suspected",
]);

export function isInboundFilterField(name: string, groups: PluginConfigFieldGroup[] = []) {
  return FIELD_NAMES.has(name) || groups.some(group =>
    (group.area === "message_scrub" || group.id === "message_scrub" || group.id.startsWith("message_scrub__"))
    && group.field_names.includes(name));
}
