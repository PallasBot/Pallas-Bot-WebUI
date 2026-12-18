import { SlidersHorizontal } from "lucide-react";
import type { LlmHistoryBehaviorRun } from "@/api/pallasTypes";
import { BEHAVIOR_OUTCOME_OPTIONS, labelOutcome, labelScene } from "@/utils/aiHistoryLabels";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import StateBlock from "@/components/StateBlock";
const BEHAVIOR_LABEL_OPTIONS = ["像人", "模板感强", "姿态不对", "带偏话题", "作为参考保留"] as const;
function BehaviorAnnotateControls({
  run,
  busy,
  onSave,
}: {
  run: LlmHistoryBehaviorRun;
  busy: boolean;
  onSave: (patch: { labels?: string[]; finalOutcome?: string | null; disabled?: boolean }) => void;
}) {
  const labels = run.manual_labels ?? [];
  const hasLabel = (label: string) => labels.includes(label);
  const outcomeValue = run.final_outcome ?? "";

  return (
    <div className="mt-2 space-y-2 border-t border-t-[var(--surface-divider)] pt-2 text-xs">
      <div role="group" aria-label="评价标签" className="flex flex-wrap gap-1">
        {BEHAVIOR_LABEL_OPTIONS.map((label) => (
          <Button
            key={label}
            size="sm"
            variant={hasLabel(label) ? "secondary" : "outline"}
            aria-pressed={hasLabel(label)}
            className="h-7 px-2 text-xs"
            disabled={busy}
            onClick={() =>
              onSave({
                labels: hasLabel(label) ? labels.filter((item) => item !== label) : [...labels, label],
              })
            }
          >
            {label}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground">回复评价结果</span>
        <Select
          value={outcomeValue || "__empty__"}
          disabled={busy}
          onValueChange={(v) => onSave({ finalOutcome: v === "__empty__" ? null : v })}
        >
          <SelectTrigger aria-label="回复评价结果" className="h-[var(--console-compact-row-height,36px)] min-h-[var(--console-compact-row-height,36px)] w-[8.5rem]">
            <SelectValue placeholder="未判定">{labelOutcome(outcomeValue)}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {BEHAVIOR_OUTCOME_OPTIONS.map((item) => (
              <SelectItem key={item.value || "empty"} value={item.value || "__empty__"}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={Boolean(run.disabled)}
            disabled={busy}
            onChange={() => onSave({ disabled: !run.disabled })}
          />
          不参与学习
        </label>
      </div>
    </div>
  );
}


export default function SessionEvaluation({ sessionBehaviorRuns, annotateBusy, loading, error, onSave, onOpenRules }: {
  sessionBehaviorRuns: LlmHistoryBehaviorRun[];
  annotateBusy: Record<string, boolean>;
  loading: boolean;
  error: Error | null;
  onSave: (run: LlmHistoryBehaviorRun, patch: { labels?: string[]; finalOutcome?: string | null; disabled?: boolean }) => void;
  onOpenRules: () => void;
}) {
  return (
      <div className="space-y-3">
        <div className="rounded-pallas-lg border bg-pallas-muted/30 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
          <p>
            添加标签、评价或排除出学习；改动自动保存
          </p>
          <Button
            size="sm"
            variant="outline"
            className="mt-2 h-7"
            icon={SlidersHorizontal}
            iconMotion="settings"
            onClick={() => onOpenRules()}
          >
            管理行为规则（进阶）
          </Button>
        </div>
        <StateBlock
          loading={loading}
          error={error}
          empty={!sessionBehaviorRuns.length}
          emptyText="暂无可评价的回复"
        >
          <div className="space-y-2">
            {sessionBehaviorRuns.map((run) => (
              <div key={run.request_id} className="rounded-pallas-lg border p-3 text-sm">
                <div className="text-xs text-muted-foreground">
                  {labelScene(run.scene)}
                  {run.final_outcome ? ` · ${labelOutcome(run.final_outcome)}` : null}
                </div>
                {run.user_text ? (
                  <details className="mt-1 text-xs text-muted-foreground">
                    <summary className="cursor-pointer">原消息</summary>
                    <p className="mt-1 whitespace-pre-wrap break-words">{run.user_text}</p>
                  </details>
                ) : null}
                <p className="mt-1 whitespace-pre-wrap break-words">{run.reply_text || "这次没有记录到回复"}</p>
                <BehaviorAnnotateControls
                  run={run}
                  busy={Boolean(annotateBusy[run.request_id])}
                  onSave={(patch) => onSave(run, patch)}
                />
              </div>
            ))}
          </div>
        </StateBlock>
      </div>
  );
}
