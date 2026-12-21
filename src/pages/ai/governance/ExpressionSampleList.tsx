import ConsolePagerBar from "@/components/ConsolePagerBar";
import { useConsoleLocalPager } from "@/hooks/useConsoleLocalPager";
import { slicePage } from "@/utils/paginate";
import type { SemanticStyleExampleData } from "@/api/pallasTypes";
import { cn } from "@/lib/utils";
import {
  ExpressionSampleActions,
  ExpressionSampleFacts,
  ExpressionSampleKind,
  type SampleScope,
  type useExpressionSampleActions,
} from "./ExpressionSampleActions";
import LearningTimestamp from "./LearningTimestamp";

function HighlightSampleMatch({ text, query }: { text: string; query: string }) {
  if (!query) return text;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.split(new RegExp(`(${escaped})`, "gi")).map((part, index) =>
    index % 2 === 0 ? part : <mark key={index} className="rounded-sm bg-primary/15 text-inherit">{part}</mark>,
  );
}

export default function ExpressionSampleList({ label, items, scope, actions, query = "", resetKey = "", className }: {
  label: string;
  items: readonly SemanticStyleExampleData[];
  scope: SampleScope;
  actions: Pick<ReturnType<typeof useExpressionSampleActions>, "openEdit" | "openDelete">;
  query?: string;
  resetKey?: string;
  className?: string;
}) {
  const pager = useConsoleLocalPager(items.length, JSON.stringify([scope.botId, scope.groupId, scope.scene, query, resetKey]), 12);
  return (
    <div className={cn("ai-learning-example-list divide-y divide-[var(--surface-divider)] border-[var(--foundation-panel-edge)]", className)}>
      <div aria-hidden className="ai-learning-workspace__sample-heading ai-learning-workspace__sample-pair bg-pallas-muted/30 px-3 py-2 text-xs font-medium text-muted-foreground sm:px-4">
        <span>前句</span><span>接话</span>
      </div>
      <div className="divide-y divide-[var(--surface-divider)]" role="list" aria-label={label}>
        {slicePage(items, pager.page, pager.pageSize).map((item) => {
          const strategy = item.behavior_strategy;
          return (
            <article role="listitem" key={item.example_id} className="min-w-0 px-3 py-3 sm:px-4">
              <div className="ai-learning-example-header">
                <div className="ai-growth-meta">
                  <ExpressionSampleKind item={item} />
                  <LearningTimestamp value={item.created_at} label="采样时间" />
                </div>
                <ExpressionSampleActions item={item} scope={scope} actions={actions} />
              </div>
              <div className="ai-learning-workspace__sample-pair mt-1.5 grid gap-2 text-sm">
                <div className="min-w-0">
                  <span className="ai-learning-workspace__sample-label block text-xs text-muted-foreground">前句</span>
                  <span className="ai-growth-primary-text whitespace-pre-wrap break-words"><HighlightSampleMatch text={item.trigger_text} query={query} /></span>
                </div>
                <div className="min-w-0">
                  <span className="ai-learning-workspace__sample-label block text-xs text-muted-foreground">接话</span>
                  <span className="ai-growth-primary-text whitespace-pre-wrap break-words font-semibold"><HighlightSampleMatch text={item.reply_text} query={query} /></span>
                </div>
              </div>
              <ExpressionSampleFacts item={item} />
              {strategy ? (
                <div className="mt-2 break-words border-t border-t-[var(--surface-divider)] pt-2 text-xs leading-5 text-muted-foreground">
                  <span className="mr-2 font-medium text-pallas-foreground/80">策略</span>
                  {strategy.scene ? <span>{strategy.scene}</span> : null}
                  {strategy.action ? <span>：{strategy.action}</span> : null}
                  {strategy.outcome ? <span>，结果：{strategy.outcome}</span> : null}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
      {items.length > 12 && <div className="px-3 py-2 sm:px-4"><ConsolePagerBar {...pager} embedded unit="组" /></div>}
    </div>
  );
}
