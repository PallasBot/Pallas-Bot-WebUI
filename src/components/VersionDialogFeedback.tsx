import TaskProgressTrack, { taskProgressPercent } from "@/components/TaskProgressTrack";
import "@/styles/version-dialog-feedback.css";

type Props = {
  busy: boolean;
  hint: string;
  percent: number | null;
  error: string;
};

/** One persistent operation result, outside the independently scrolling catalog. */
export default function VersionDialogFeedback({ busy, hint, percent, error }: Props) {
  if (!busy && !error) return null;
  const reported = taskProgressPercent(percent);
  const label = hint || "正在处理…";
  return (
    <div className="version-select-dialog__feedback" aria-label="版本操作反馈">
      {error ? (
        <p className="alert alert--err m-0 break-words" role="alert" tabIndex={0}>{error}</p>
      ) : (
        <div className="grid min-w-0 gap-2 text-sm" role="status" aria-live="polite">
          <div className="flex min-w-0 items-start justify-between gap-2">
            <span className="min-w-0 break-words">{label}</span>
            {reported !== undefined && <span className="muted shrink-0">{Math.round(reported)}%</span>}
          </div>
          <TaskProgressTrack label="版本操作进度" value={reported} />
        </div>
      )}
    </div>
  );
}
