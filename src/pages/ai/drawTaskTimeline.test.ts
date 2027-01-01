import { expect, it } from "vitest";
import type { MediaTaskStage } from "@/api/mediaTasksApi";
import { groupMediaTimeline } from "./drawTaskTimeline";

const stage = (detail: string, status: string, at: number, attempt?: number): MediaTaskStage =>
  ({ event: "stage", detail, status, at, attempt });

it("merges matching draw boundaries at the recorded end, preserving retry identity and other events", () => {
  const rows: MediaTaskStage[] = [
    { event: "submitted", at: 0 },
    stage("draw_edit", "started", 1, 1),
    stage("draw_edit", "started", 2, 2),
    stage("draw_edit", "failed", 3, 1),
    stage("draw_download", "started", 4),
    stage("draw_edit", "completed", 5, 2),
    stage("draw_download", "completed", 6),
    { event: "succeeded", at: 7 },
  ];
  const grouped = groupMediaTimeline(rows, true);
  expect(grouped.map(row => row.index)).toEqual([0, 3, 5, 6, 7]);
  expect(grouped[1].start).toBe(rows[1]);
  expect(grouped[2].start).toBe(rows[2]);
  expect(grouped[3].start).toBe(rows[4]);
  expect(grouped[1].stage.status).toBe("failed");
  expect(grouped[2].stage.status).toBe("completed");
});

it("retains orphan starts/ends, malformed times, unknown stages/status and other attempts", () => {
  const rows = [
    stage("draw_references", "completed", 1),
    stage("draw_edit", "started", 4, 1),
    stage("draw_edit", "failed", 3, 1),
    stage("draw_generation", "started", 5, 2),
    stage("draw_generation", "completed", 6, 3),
    stage("draw_download", "started", 7),
    stage("draw_download", "unknown", 8),
    stage("draw_download", "completed", 9),
    stage("draw_delivery", "started", Number.NaN),
    stage("draw_delivery", "failed", 10),
    stage("draw_private_stage", "started", 11),
    stage("draw_private_stage", "completed", 12),
    stage("synthesize", "started", 13),
    stage("synthesize", "completed", 14),
    stage("draw_delivery", "started", 15),
  ];
  const grouped = groupMediaTimeline(rows, true);
  expect(grouped.map(row => row.stage)).toEqual(rows);
  expect(grouped.every(row => row.start === undefined)).toBe(true);
});

it("pairs only the most recent duplicate start and never crosses a task terminal edge", () => {
  const rows = [
    stage("draw_edit", "started", 1, 1),
    stage("draw_edit", "started", 2, 1),
    stage("draw_edit", "completed", 3, 1),
    stage("draw_delivery", "started", 4),
    { event: "failed", at: 5 },
    stage("draw_delivery", "failed", 6),
  ];
  const grouped = groupMediaTimeline(rows, true);
  expect(grouped.map(row => row.index)).toEqual([0, 2, 3, 4, 5]);
  expect(grouped[1].start).toBe(rows[1]);
  expect(grouped[4].start).toBeUndefined();
});

it("never collapses a non-draw task even if its stage name happens to match", () => {
  const rows = [stage("draw_edit", "started", 1), stage("draw_edit", "completed", 2)];
  expect(groupMediaTimeline(rows, false)).toEqual(rows.map((item, index) => ({ stage: item, index })));
});
