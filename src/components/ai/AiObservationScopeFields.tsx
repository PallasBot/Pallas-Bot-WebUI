import { queryKeys } from "@/api/queryKeys";
import { useMemo, useRef, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bot, Users } from "lucide-react";
import { fetchGroupList, fetchInstances } from "@/api/fullConsole";
import {
  parseScopeBotId,
  useAiObservationScope,
} from "@/components/ai/AiObservationScopeContext";
import BotAccountCombobox from "@/components/BotAccountCombobox";
import ChromeField, { ChromeOptionLabel } from "@/components/ChromeField";
import { CHROME_TOOLS_CLUSTER } from "@/components/ChromeTools";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { useBotFavorites } from "@/hooks/useBotFavorites";
import { botSelectDropdownLabel } from "@/utils/botDisplay";

const ALL_BOTS = "__all__";
const ALL_GROUPS = "__all_groups__";

/**
 * 观测顶栏 Bot / 群过滤（ChromeField）。
 * 是否展示由分段 `scope` 决定；Bot：有实例时下拉，否则数字输入。
 * 群：已选 Bot 时用 Combobox（可搜 / 手输群号），否则数字输入。
 */
export default function AiObservationScopeFields({
  showBot = true,
  showGroup = true,
  compactAccount = false,
  includePrivateGroup = false,
}: {
  showBot?: boolean;
  showGroup?: boolean;
  compactAccount?: boolean;
  includePrivateGroup?: boolean;
}) {
  const { botId, groupId, setBotId, setGroupId } = useAiObservationScope();
  const botEditing = useRef(false);
  const groupEditing = useRef(false);
  const { favorites } = useBotFavorites();
  const instQ = useQuery({ queryKey: queryKeys.instances, queryFn: () => fetchInstances() });

  const botOptions = useMemo(() => {
    const data = instQ.data;
    if (!data) return [];
    const seen = new Set<string>();
    const out: Array<{ id: string; nickname: string }> = [];
    for (const b of data.nonebot_bots ?? []) {
      const id = String(b.self_id || "").trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push({ id, nickname: data.bot_profiles?.[id]?.nickname?.trim() || "" });
    }
    for (const cfg of data.db_bot_configs ?? []) {
      const id = String(cfg.account ?? "").trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push({ id, nickname: data.bot_profiles?.[id]?.nickname?.trim() || "" });
    }
    return out;
  }, [instQ.data]);

  const botNum = parseScopeBotId(botId);
  const botReady = botNum != null;
  const groupsQ = useQuery({
    queryKey: ["group-list", String(botNum ?? "")],
    queryFn: () => fetchGroupList(botNum ?? 0),
    enabled: showGroup && botReady,
  });

  const groupOptions = useMemo(() => {
    const out: ComboboxOption[] = [
      {
        value: ALL_GROUPS,
        label: <ChromeOptionLabel icon={Users}>{includePrivateGroup ? "全部会话" : "全部群"}</ChromeOptionLabel>,
        keywords: "全部群 全部会话",
      },
    ];
    if (includePrivateGroup) {
      out.push({
        value: "0",
        label: "私聊（群 0）",
        keywords: "私聊 群 0",
      });
    }
    const rows = groupsQ.data?.groups ?? [];
    const seen = new Set<string>(includePrivateGroup ? ["0"] : []);
    for (const g of rows) {
      const id = String(g.group_id ?? "").trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const name = String(g.group_name ?? "").trim();
      out.push({
        value: id,
        label: name ? `${name}（${id}）` : id,
        triggerLabel: name || id,
        keywords: `${id} ${name}`,
      });
    }
    const cur = groupId.trim();
    if (cur && !seen.has(cur)) {
      out.push({ value: cur, label: cur, keywords: cur });
    }
    return out;
  }, [groupId, groupsQ.data?.groups, includePrivateGroup]);

  const useSelect = botOptions.length > 0;
  const selected = botOptions.find((b) => b.id === botId.trim());

  const renderAccount = (control: ReactNode) => compactAccount
    ? <div className="ai-session-frame__account">{control}</div>
    : <ChromeField label="Bot" icon={Bot} className="shrink-0">{control}</ChromeField>;

  /* 须 shrink-0 + nowrap：顶栏 chrome-row 横向滚动依赖子项不被压窄换行 */
  return (
    <div className={CHROME_TOOLS_CLUSTER}>
      {showBot ? renderAccount(
          useSelect ? (
            <BotAccountCombobox
              value={botId.trim() || ALL_BOTS}
              onValueChange={(v) => setBotId(v === ALL_BOTS ? "" : v)}
              bots={botOptions}
              favorites={favorites}
              leadingOption={{
                value: ALL_BOTS,
                label: compactAccount ? "全部账号" : <ChromeOptionLabel icon={Bot}>全部账号</ChromeOptionLabel>,
                keywords: "全部 Bot",
              }}
              placeholder={compactAccount ? "全部账号" : "全部 Bot"}
              ariaLabel={compactAccount ? "会话账号" : undefined}
              title={
                selected
                  ? botSelectDropdownLabel(selected.nickname, selected.id)
                  : botId.trim()
                    ? botId
                    : undefined
              }
            />
          ) : (
            <Input
              className="h-9 w-[7.5rem] shrink-0"
              inputMode="numeric"
              placeholder={compactAccount || includePrivateGroup ? "全部账号" : "Bot QQ"}
              aria-label={compactAccount ? "会话账号" : "Bot QQ"}
              value={botId}
              onFocus={() => { botEditing.current = false; }}
              onChange={(e) => {
                setBotId(e.target.value, { replace: botEditing.current });
                botEditing.current = true;
              }}
              onBlur={() => { botEditing.current = false; }}
            />
          ),
      ) : null}

      {showGroup ? (
        <ChromeField label="群" icon={Users} className="shrink-0">
          {botReady || includePrivateGroup ? (
            <Combobox
              value={groupId.trim() || ALL_GROUPS}
              onValueChange={(v) => setGroupId(v === ALL_GROUPS ? "" : v)}
              options={groupOptions}
              placeholder={includePrivateGroup ? "全部会话" : "全部群"}
              searchPlaceholder="搜索或输入群号…"
              emptyText="无匹配群"
              searchCount={(groupsQ.data?.groups ?? []).length}
              allowCustom
              ariaLabel="群号过滤"
              triggerClassName="h-9 w-auto min-w-[7.5rem] max-w-[12rem] shrink-0"
            />
          ) : (
            <Input
              className="h-9 w-[7.5rem] shrink-0"
              inputMode="numeric"
              placeholder="群号可空"
              aria-label="群号过滤"
              value={groupId}
              onFocus={() => { groupEditing.current = false; }}
              onChange={(e) => {
                setGroupId(e.target.value, { replace: groupEditing.current });
                groupEditing.current = true;
              }}
              onBlur={() => { groupEditing.current = false; }}
            />
          )}
        </ChromeField>
      ) : null}
    </div>
  );
}
