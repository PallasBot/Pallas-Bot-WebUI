import { Layers, Server, SlidersHorizontal, Sparkles, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import {
  AI_CONFIG_SECTIONS,
  type AiConfigSectionId,
} from "@/config/aiConfigSections";
import { useAiConfigChromeSlots } from "@/components/ai/AiConfigChromeContext";
import ChromeField, { ChromeOptionLabel } from "@/components/ChromeField";
import ChromeTools, {
  CHROME_SELECT_TRIGGER,
} from "@/components/ChromeTools";
import RefreshIconButton from "@/components/RefreshIconButton";
import SearchInput from "@/components/SearchInput";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const SECTION_ICONS: Record<AiConfigSectionId, LucideIcon> = {
  provider: Server,
  dialogue: Sparkles,
  budget: SlidersHorizontal,
};

/**
 * AI 配置工具条只负责分区和筛选；页面动作由标题栏承接。
 */
export default function AiConfigChromeTools({
  section,
  onSectionChange,
  search,
  className,
  hideSectionSelect = false,
}: {
  section: AiConfigSectionId;
  onSectionChange: (id: AiConfigSectionId) => void;
  search?: {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
  };
  className?: string;
  hideSectionSelect?: boolean;
}) {
  const slots = useAiConfigChromeSlots();
  const middle = slots.middle;
  const currentMeta = AI_CONFIG_SECTIONS.find((s) => s.id === section);
  const currentLabel = currentMeta?.label ?? "分段";

  if (hideSectionSelect && !middle && !search) return null;

  return (
    <ChromeTools sticky wrapOnNarrow className={className}>
      {!hideSectionSelect ? (
        <ChromeField label="选择" icon={Layers} className="shrink-0">
          <Select value={section} onValueChange={(v) => onSectionChange(v as AiConfigSectionId)}>
            <SelectTrigger aria-label="配置分段" className={CHROME_SELECT_TRIGGER}>
              <SelectValue placeholder="选择">
                <ChromeOptionLabel icon={SECTION_ICONS[section] ?? Layers}>
                  {currentLabel}
                </ChromeOptionLabel>
              </SelectValue>
            </SelectTrigger>
            <SelectContent align="start">
              {AI_CONFIG_SECTIONS.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  <ChromeOptionLabel icon={SECTION_ICONS[s.id] ?? Layers}>{s.label}</ChromeOptionLabel>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </ChromeField>
      ) : null}

      {middle}

      {search ? (
        <SearchInput
          value={search.value}
          onValueChange={search.onChange}
          aria-label={search.placeholder ?? "搜索配置"}
          placeholder={search.placeholder ?? "搜索…"}
          className="min-w-[8rem] w-[min(16rem,100%)] shrink-0"
        />
      ) : null}
    </ChromeTools>
  );
}

export function AiConfigPageActions({
  onRefresh,
  refreshing = false,
  trailing,
  showLabel = false,
}: {
  onRefresh?: () => void | Promise<unknown>;
  refreshing?: boolean;
  trailing?: ReactNode;
  showLabel?: boolean;
}) {
  const slots = useAiConfigChromeSlots();
  const refresh = slots.onRefresh ?? onRefresh;
  return (
    <>
      {slots.trailing}
      {trailing}
      {refresh ? (
        <RefreshIconButton busy={refreshing} label="刷新" showLabel={showLabel} onClick={refresh} />
      ) : null}
    </>
  );
}
