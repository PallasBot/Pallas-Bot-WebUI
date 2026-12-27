import { useMemo } from "react";
import { Bot } from "lucide-react";
import { ChromeOptionLabel } from "@/components/ChromeField";
import type { ReactNode } from "react";
import BotSelectLabel from "@/components/BotSelectLabel";
import { CHROME_BOT_ACCOUNT_SELECT } from "@/components/ChromeTools";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { cn } from "@/lib/utils";
import {
  botAccountFavoriteRank,
  botSelectDropdownLabel,
  botSelectTriggerLabel,
} from "@/utils/botDisplay";

export type BotAccountOption = {
  id: string;
  nickname?: string | null;
};

export type BotAccountComboboxProps = {
  value: string;
  onValueChange: (value: string) => void;
  bots: BotAccountOption[];
  /** 空选 / 全部等前置项；value 为约定哨兵（如 `__none__` / `__all__`） */
  leadingOption?: { value: string; label: ReactNode; keywords?: string };
  /** 复用既有收藏集合：列表内收藏账号排前 */
  favorites?: ReadonlySet<number> | null;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  searchThreshold?: number;
  triggerClassName?: string;
  contentClassName?: string;
  ariaLabel?: string;
  ariaDescribedBy?: string;
  title?: string;
  disabled?: boolean;
  loading?: boolean;
  id?: string;
  memoryKey?: string;
};

/**
 * 控制台 Bot 账号 Combobox（Popover + Command）。
 * 触发器只显示昵称；列表显示「昵称（账号）」；选项 ≥ searchThreshold 时显示搜索。
 * 传入 favorites 时收藏实例排前（不在此组件内增删收藏）。
 */
export default function BotAccountCombobox({
  value,
  onValueChange,
  bots,
  leadingOption,
  favorites,
  placeholder = "请选择 Bot…",
  searchPlaceholder = "搜索昵称或账号…",
  emptyText = "无匹配账号",
  searchThreshold = 8,
  triggerClassName,
  contentClassName,
  ariaLabel = "当前 Bot 账号",
  ariaDescribedBy,
  title,
  disabled,
  loading,
  id,
  memoryKey,
}: BotAccountComboboxProps) {
  const resolvedTriggerClassName = cn(CHROME_BOT_ACCOUNT_SELECT, triggerClassName);
  const sortedBots = useMemo(() => {
    const rows = [...bots];
    rows.sort((a, b) => {
      const fa = botAccountFavoriteRank(favorites, a.id);
      const fb = botAccountFavoriteRank(favorites, b.id);
      if (fa !== fb) return fb - fa;
      const na = String(a.nickname || "").trim();
      const nb = String(b.nickname || "").trim();
      // Unknown/offline nicknames must not fill the first screen ahead of known names.
      if (Boolean(na) !== Boolean(nb)) return na ? -1 : 1;
      const cmp = na.localeCompare(nb, "zh-CN");
      if (cmp !== 0) return cmp;
      return String(a.id).localeCompare(String(b.id), "zh-CN", { numeric: true });
    });
    return rows;
  }, [bots, favorites]);

  const options = useMemo(() => {
    const out: ComboboxOption[] = [];
    if (leadingOption) {
      out.push({
        value: leadingOption.value,
        label: typeof leadingOption.label === "string" ? <ChromeOptionLabel icon={Bot}>{leadingOption.label}</ChromeOptionLabel> : leadingOption.label,
        keywords: leadingOption.keywords ?? String(leadingOption.label),
      });
    }
    for (const b of sortedBots) {
      const idStr = String(b.id).trim();
      if (!idStr) continue;
      const nick = b.nickname?.trim() || "";
      out.push({
        value: idStr,
        label: <BotSelectLabel nickname={nick || undefined} account={idStr} />,
        triggerLabel: <ChromeOptionLabel icon={Bot}>{botSelectTriggerLabel(nick, idStr)}</ChromeOptionLabel>,
        keywords: botSelectDropdownLabel(nick, idStr),
      });
    }
    return out;
  }, [leadingOption, sortedBots]);

  const resolvedTitle =
    title ??
    (() => {
      if (!value || (leadingOption && value === leadingOption.value)) return undefined;
      const cur = sortedBots.find((b) => String(b.id) === value);
      if (!cur) return value;
      return botSelectDropdownLabel(cur.nickname, cur.id);
    })();

  return (
    <Combobox
      id={id}
      value={value}
      onValueChange={onValueChange}
      options={options}
      placeholder={placeholder}
      leadingIcon={Bot}
      loading={loading}
      searchPlaceholder={searchPlaceholder}
      emptyText={emptyText}
      searchThreshold={searchThreshold}
      searchCount={sortedBots.length}
      triggerClassName={resolvedTriggerClassName}
      contentClassName={contentClassName}
      ariaLabel={ariaLabel}
      ariaDescribedBy={ariaDescribedBy}
      title={resolvedTitle}
      disabled={disabled}
      memoryKey={memoryKey}
    />
  );
}
