import { Eye } from "lucide-react";
import type { ReactNode } from "react";
import {
  AI_OBSERVATION_SECTIONS,
  aiObservationMeta,
  type AiObservationSectionId,
} from "@/config/aiObservationSections";
import { useAiObservationChromeSlots } from "@/components/ai/AiObservationChromeContext";
import AiObservationScopeFields from "@/components/ai/AiObservationScopeFields";
import ChromeField, { ChromeOptionLabel } from "@/components/ChromeField";
import ChromeTools, {
  CHROME_SELECT_TRIGGER,
} from "@/components/ChromeTools";
import RefreshIconButton from "@/components/RefreshIconButton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/**
 * AI 观测工具条只负责分段、范围和筛选。
 */
export default function AiObservationChromeTools({
  section,
  onSectionChange,
  className,
}: {
  section: AiObservationSectionId;
  onSectionChange: (id: AiObservationSectionId) => void;
  className?: string;
}) {
  const slots = useAiObservationChromeSlots();
  const middle = slots.middle;
  const currentLabel = AI_OBSERVATION_SECTIONS.find((s) => s.id === section)?.label ?? "分段";
  const scope = aiObservationMeta(section).scope;
  const showBot = Boolean(scope?.bot);
  const showGroup = Boolean(scope?.group);
  const showScope = showBot || showGroup;

  return (
    <ChromeTools wrapOnNarrow className={className}>
      <ChromeField label="选择" icon={Eye} className="shrink-0">
        <Select
          value={section}
          onValueChange={(v) => onSectionChange(v as AiObservationSectionId)}
        >
          <SelectTrigger aria-label="观测分段" className={CHROME_SELECT_TRIGGER}>
            <SelectValue placeholder="选择">
              <ChromeOptionLabel icon={Eye}>{currentLabel}</ChromeOptionLabel>
            </SelectValue>
          </SelectTrigger>
          <SelectContent align="start">
            {AI_OBSERVATION_SECTIONS.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                <ChromeOptionLabel icon={Eye}>{s.label}</ChromeOptionLabel>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </ChromeField>

      {showScope ? (
        <AiObservationScopeFields
          showBot={showBot}
          showGroup={showGroup}
          includePrivateGroup={section === "tasks"}
        />
      ) : null}
      {middle}

    </ChromeTools>
  );
}

export function AiObservationPageActions({
  onRefresh,
  refreshing = false,
  trailing,
}: {
  onRefresh?: () => void;
  refreshing?: boolean;
  trailing?: ReactNode;
}) {
  const slots = useAiObservationChromeSlots();
  const refresh = slots.onRefresh ?? onRefresh;
  return (
    <>
      {slots.trailing}
      {trailing}
      {refresh ? (
        <RefreshIconButton busy={refreshing} label="刷新" onClick={refresh} />
      ) : null}
    </>
  );
}
