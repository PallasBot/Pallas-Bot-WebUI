import { formatLocalDateTime } from "@/utils/localDateTime";
import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { axiosErrorDetail } from "@/api/http";
import { fetchCommunityCorpusHot, fetchLocalCorpusHot } from "@/api/fullConsole";
import type { CommunityCorpusHotData, CommunityHotTab } from "@/api/pallasTypes";
import ConsoleHint from "@/components/ConsoleHint";
import SegTabs from "@/components/SegTabs";
import { rankHotItems } from "@/utils/hotBubbleLayout";
import { cn } from "@/lib/utils";

export const COMMUNITY_HOT_TAB_OPTIONS = [
  { value: "fleet", label: "部署汇总" },
  { value: "pool", label: "共享池累计" },
  { value: "month", label: "近 30 天" },
] as const;

type HotResult = { key: string; data: CommunityCorpusHotData | null; error?: string };

export default function CorpusWordCloud({
  source = "community",
  reloadToken = 0,
  tab: tabProp,
  onTabChange,
  onBusyChange,
  showTabs = true,
}: {
  source?: "community" | "local";
  reloadToken?: number;
  tab?: CommunityHotTab;
  onTabChange?: (tab: CommunityHotTab) => void;
  onBusyChange?: (busy: boolean) => void;
  showTabs?: boolean;
}) {
  const [internalTab, setInternalTab] = useState<CommunityHotTab>("fleet");
  const tab = tabProp ?? internalTab;
  const scopeKey = source === "local" ? source : `${source}:${tab}`;
  const requestKey = `${scopeKey}:${reloadToken}`;
  const [result, setResult] = useState<HotResult | null>(null);
  const [choice, setChoice] = useState<{ scope: string; keyword: string } | null>(null);
  const previousReload = useRef(0);

  useEffect(() => {
    let current = true;
    onBusyChange?.(true);
    const bypassCache = reloadToken !== previousReload.current;
    previousReload.current = reloadToken;
    const fetchHot = source === "local"
      ? fetchLocalCorpusHot({ bypassCache })
      : fetchCommunityCorpusHot(tab, { bypassCache });
    void fetchHot.then(
      (data) => { if (current) setResult({ key: requestKey, data }); },
      (error) => {
        if (current) setResult({ key: requestKey, data: null, error: axiosErrorDetail(error) || "刷新后重试" });
      },
    ).finally(() => { if (current) onBusyChange?.(false); });
    return () => {
      current = false;
      onBusyChange?.(false);
    };
  }, [requestKey, reloadToken, source, tab, onBusyChange]);

  const settled = result?.key === requestKey ? result : null;
  const ranked = useMemo(() => rankHotItems(settled?.data?.items ?? []), [settled]);
  const isFleet = source === "community" && tab === "fleet";
  const isPoolRanking = source === "community" && !isFleet;
  const recentDays = tab === "day" ? 1 : tab === "week" ? 7 : 30;
  const scopeLabel = source === "local" ? "本机各群累计" : isFleet ? "近 24 小时各部署上报的热度合计，不含代表回复" : tab === "pool"
    ? "公共中心离线榜单，累计热度"
    : `公共中心离线榜单，统计快照前 ${recentDays} 天`;
  const asOf = settled?.data?.as_of;
  const asOfDate = asOf ? new Date(asOf) : null;
  const asOfText = asOfDate && Number.isFinite(asOfDate.getTime()) ? formatLocalDateTime(asOfDate) : "";
  const selectTab = (value: string) => {
    const next = COMMUNITY_HOT_TAB_OPTIONS.find(({ value: option }) => option === value)?.value;
    if (!next || next === tab) return;
    if (tabProp === undefined) setInternalTab(next);
    onTabChange?.(next);
  };

  return (
    <div className="space-y-2">
      {source === "community" && showTabs ? (
        <SegTabs ariaLabel="热词统计范围" fullOnNarrow value={tab} onValueChange={selectTab} options={COMMUNITY_HOT_TAB_OPTIONS} />
      ) : null}
      <p className="text-xs text-muted-foreground">{scopeLabel}{isPoolRanking ? "；刷新不会重新计算公共中心快照" : ""}</p>
      {settled?.data?.stale && <ConsoleHint>更新失败，显示上次成功读取的榜单</ConsoleHint>}
      {asOfText ? <p className="text-xs text-muted-foreground">榜单截至 {asOfText}</p> : null}
      {!settled ? <ConsoleBlockSkeleton label="读取热词" />
        : settled.error ? <ConsoleHint>热词加载失败：{settled.error}</ConsoleHint>
        : !ranked.length ? (
          <p className="py-3 text-sm text-muted-foreground">
            {source === "local" ? "暂无本机热词"
              : isFleet ? "暂无近 24 小时上报的热词"
                : tab === "pool" ? "共享池快照暂无热词" : `该快照近 ${recentDays} 天暂无热词`}
          </p>
        ) : (
          <ol aria-label={source === "local" ? "本机热词排名" : "社区热词排名"} className="divide-y divide-[var(--surface-divider)] rounded-pallas-lg border border-[var(--foundation-panel-edge)]">
            {ranked.map(({ item, rank, scoreRatio }) => {
              const selected = choice?.scope === scopeKey && choice.keyword === item.keywords;
              const answers = item.answers ?? [];
              return (
                <li key={item.keywords} className="min-w-0">
                  <button
                    type="button"
                    aria-expanded={selected}
                    onClick={() => setChoice(selected ? null : { scope: scopeKey, keyword: item.keywords })}
                    className={cn(
                      "grid min-h-11 w-full min-w-0 grid-cols-[1.5rem_minmax(0,1fr)_auto_auto] items-center gap-2 rounded-pallas-sm px-3 py-2 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:gap-3 sm:px-4",
                      selected ? "bg-muted/55" : "hover:bg-muted/35",
                    )}
                  >
                    <span className={cn("tabular-nums", rank <= 3 ? "font-semibold text-foreground" : "text-muted-foreground")} aria-hidden>{rank}</span>
                    <span className="min-w-0">
                      <span className="block font-medium [overflow-wrap:anywhere]">{item.keywords}</span>
                      <span aria-hidden className="mt-1 block h-1 overflow-hidden rounded-sm bg-muted">
                        <span className="block h-full bg-primary/55" style={{ width: `${Math.min(1, Math.max(0, scoreRatio)) * 100}%` }} />
                      </span>
                    </span>
                    <span className="tabular-nums text-xs text-muted-foreground"><span className="sr-only">热度 </span>{item.score}</span>
                    <ChevronDown aria-hidden className={cn("size-4 text-muted-foreground", selected && "rotate-180")} />
                  </button>
                  {selected ? (
                    <div className="min-w-0 border-t border-t-[var(--surface-divider)] px-3 py-2.5 sm:px-4">
                      <h3 className="text-xs font-semibold text-muted-foreground">代表回复</h3>
                      {answers.length ? (
                        <ul className="mt-1 divide-y divide-[var(--surface-divider)]">
                          {answers.map((answer, index) => (
                            <li key={index} className="py-1.5">
                              <p className="text-sm [overflow-wrap:anywhere]">{answer.message || answer.answer_keywords || "（无文案）"}</p>
                              <p className="mt-0.5 text-xs text-muted-foreground">学习次数 {answer.count}</p>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-1 text-xs text-muted-foreground">{isFleet ? "部署汇总不含代表回复" : "暂无代表回复"}</p>
                      )}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
    </div>
  );
}
