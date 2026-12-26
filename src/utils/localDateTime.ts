/** Local browser time for display only. Never use this to serialize API timestamps. */
export function formatLocalDateTime(
  date: Date,
  mode: "full" | "compact" | "date" | "month-day" | "minutes" = "full",
): string {
  if (!Number.isFinite(date.getTime())) return "—";
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const fullDate = `${date.getFullYear()}-${day}`;
  const clock = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  if (mode === "date") return fullDate;
  if (mode === "month-day") return day;
  if (mode === "compact") return `${date.getFullYear() === new Date().getFullYear() ? day : fullDate} ${clock}`;
  if (mode === "minutes") return `${fullDate} ${clock}`;
  return `${fullDate} ${clock}:${pad(date.getSeconds())}`;
}
