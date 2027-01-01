import type { MediaTaskStage } from "@/api/mediaTasksApi";

const DRAW_STAGES = new Set(["draw_references", "draw_edit", "draw_generation", "draw_download", "draw_delivery"]);

export type MediaTimelineRow = { stage: MediaTaskStage; index: number; start?: MediaTaskStage };

/** Pair observed start/end edges of the same known draw stage and attempt.
 * A paired row is located at its terminal event, leaving other events in recorded order.
 */
export function groupMediaTimeline(stages: MediaTaskStage[], draw: boolean): MediaTimelineRow[] {
  if (!draw) return stages.map((stage, index) => ({ stage, index }));
  const pending = new Map<string, number>();
  const starts = new Map<number, MediaTaskStage>();
  const omitted = new Set<number>();
  stages.forEach((stage, index) => {
    if (stage.event !== "stage") {
      if (["succeeded", "failed", "cancelled", "timeout", "interrupted"].includes(stage.event)) pending.clear();
      return;
    }
    if (!stage.detail || !DRAW_STAGES.has(stage.detail)
      || (stage.attempt != null && (!Number.isSafeInteger(stage.attempt) || stage.attempt <= 0))) return;
    const key = `${stage.detail}:${String(stage.attempt)}`;
    if (stage.status === "started") {
      pending.set(key, index);
      return;
    }
    const earlier = pending.get(key);
    pending.delete(key);
    if (earlier === undefined || (stage.status !== "completed" && stage.status !== "failed")) return;
    const start = stages[earlier];
    if (!Number.isFinite(start.at) || !Number.isFinite(stage.at) || stage.at < start.at) return;
    starts.set(index, start);
    omitted.add(earlier);
  });
  return stages.flatMap((stage, index) => omitted.has(index) ? [] : [{ stage, index, start: starts.get(index) }]);
}
