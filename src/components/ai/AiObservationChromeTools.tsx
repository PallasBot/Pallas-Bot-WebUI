import type { ReactNode } from "react";
import { aiObservationMeta, type AiObservationSectionId } from "@/config/aiObservationSections";
import { useAiObservationChromeSlots } from "@/components/ai/AiObservationChromeContext";
import AiObservationScopeFields from "@/components/ai/AiObservationScopeFields";
import ChromeTools from "@/components/ChromeTools";
import RefreshIconButton from "@/components/RefreshIconButton";

/**
 * AI 观测工具条只放当前页筛选，导航独立。
 */
export default function AiObservationChromeTools({
  section,
  className,
}: {
  section: AiObservationSectionId;
  className?: string;
}) {
  const slots = useAiObservationChromeSlots();
  const middle = slots.middle;
  const scope = aiObservationMeta(section).scope;
  const showBot = Boolean(scope?.bot);
  const showGroup = Boolean(scope?.group);
  const showScope = showBot || showGroup;

  if (!showScope && !middle) return null;

  return (
    <ChromeTools wrapOnNarrow className={className}>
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
  onRefresh?: () => void | Promise<unknown>;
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
