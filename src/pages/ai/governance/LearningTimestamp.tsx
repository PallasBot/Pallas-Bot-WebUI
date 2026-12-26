import { formatLocalDateTime } from "@/utils/localDateTime";

export default function LearningTimestamp({ value, label }: { value: unknown; label: string }) {
  const unix = Number(value);
  const stamp = new Date(unix * 1000);
  if (!Number.isFinite(unix) || unix <= 0 || !Number.isFinite(stamp.getTime())) return null;
  const full = formatLocalDateTime(stamp);
  return (
    <time dateTime={stamp.toISOString()} title={label + " " + full}
      aria-label={label + " " + full}
      className="whitespace-nowrap text-xs tabular-nums text-muted-foreground"
    >
      {formatLocalDateTime(stamp, "compact")}
    </time>
  );
}
