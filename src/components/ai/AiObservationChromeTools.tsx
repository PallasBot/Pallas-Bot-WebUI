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
  inline = false,
}: {
  section: AiObservationSectionId;
  className?: string;
  inline?: boolean;
}) {
  const slots = useAiObservationChromeSlots();
  const middle = slots.middle;
  const scope = aiObservationMeta(section).scope;
  const showBot = Boolean(scope?.bot);
  const showGroup = Boolean(scope?.group);
  const showScope = showBot || showGroup;

  if (!showScope && !middle && !slots.side) return null;

  const scopeFields = showScope ? (
    <AiObservationScopeFields
      showBot={showBot}
      showGroup={showGroup}
      includePrivateGroup={section === "tasks"}
    />
  ) : null;

  if (inline) return <div className={className}>{scopeFields}{middle}{slots.side}</div>;

  const toolbar = (
    <ChromeTools wrapOnNarrow className={className}>
      {scopeFields}
      {middle}
    </ChromeTools>
  );
  return slots.side ? <div className="ai-observation-filter-row flex min-w-0 flex-wrap items-center justify-between gap-2">
    {toolbar}
    <div className="ml-auto flex shrink-0 items-center">{slots.side}</div>
  </div> : toolbar;
}

export function AiObservationRefresh({
  onRefresh,
  refreshing = false,
  showLabel = false,
}: {
  onRefresh?: () => void | Promise<unknown>;
  refreshing?: boolean;
  showLabel?: boolean;
}) {
  const slots = useAiObservationChromeSlots();
  const refresh = slots.onRefresh ?? onRefresh;
  return refresh ? <RefreshIconButton busy={refreshing} label="刷新" showLabel={showLabel} onClick={refresh} /> : null;
}

export function AiObservationPageActions({
  onRefresh,
  refreshing = false,
  trailing,
  showRefresh = true,
}: {
  onRefresh?: () => void | Promise<unknown>;
  refreshing?: boolean;
  trailing?: ReactNode;
  showRefresh?: boolean;
}) {
  const slots = useAiObservationChromeSlots();
  return (
    <>
      {slots.trailing}
      {trailing}
      {showRefresh ? <AiObservationRefresh onRefresh={onRefresh} refreshing={refreshing} /> : null}
    </>
  );
}
