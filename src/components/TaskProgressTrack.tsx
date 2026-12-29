import "@/styles/task-progress-track.css";

/** Unknown work has no numerical completion value, even while its indicator animates. */
export function taskProgressPercent(value?: number | null) {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : undefined;
}

export default function TaskProgressTrack({ value, label }: { value?: number | null; label: string }) {
  const percent = taskProgressPercent(value);
  return (
    <div className="task-progress-track" role="progressbar" aria-label={label}
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent === undefined ? undefined : Math.round(percent)}>
      <span className={percent === undefined ? "task-progress-track__fill task-progress-track__fill--busy" : "task-progress-track__fill"}
        style={percent === undefined ? undefined : { width: percent + "%" }} />
    </div>
  );
}
