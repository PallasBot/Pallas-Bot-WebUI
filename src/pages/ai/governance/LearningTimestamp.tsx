const shortDate = new Intl.DateTimeFormat("zh-CN", {
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export default function LearningTimestamp({ value, label }: { value: unknown; label: string }) {
  const unix = Number(value);
  const stamp = new Date(unix * 1000);
  if (!Number.isFinite(unix) || unix <= 0 || !Number.isFinite(stamp.getTime())) return null;
  const full = stamp.toLocaleString();
  return (
    <time dateTime={stamp.toISOString()} title={label + " " + full}
      aria-label={label + " " + full}
      className="whitespace-nowrap text-xs tabular-nums text-muted-foreground"
    >
      {shortDate.format(stamp)}
    </time>
  );
}
