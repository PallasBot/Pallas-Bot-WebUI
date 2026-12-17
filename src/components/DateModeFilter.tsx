import { Calendar, CalendarRange } from "lucide-react";
import { format, parse, isValid, addDays } from "date-fns";
import { DateRangePicker } from "@/components/DatePicker";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = {
  /** yyyy-MM-dd */
  start: string;
  end: string;
  onStartChange: (iso: string) => void;
  onEndChange: (iso: string) => void;
  className?: string;
  /** toolbar：对齐 ChromeTools 普通控件 */
  size?: "default" | "toolbar";
  disabled?: boolean;
  /** 日历禁选：无数据日等 */
  isDayDisabled?: (iso: string) => boolean;
};

function todayIso(): string {
  return format(new Date(), "yyyy-MM-dd");
}

function shiftIso(iso: string, delta: number): string {
  const d = parse(iso.slice(0, 10), "yyyy-MM-dd", new Date());
  if (!isValid(d)) return iso;
  return format(addDays(d, delta), "yyyy-MM-dd");
}

/**
 * 起止日期筛选（同一天即单日）；工具条可带今日 / 7 天快捷。
 */
export default function DateModeFilter({
  start,
  end,
  onStartChange,
  onEndChange,
  className,
  size = "default",
  disabled = false,
  isDayDisabled,
}: Props) {
  const toolbar = size === "toolbar";
  const fieldH = toolbar
    ? "h-[var(--chrome-field-h,var(--console-row-height,40px))] min-h-[var(--chrome-field-h,var(--console-row-height,40px))]"
    : "h-[var(--console-compact-row-height,36px)] min-h-[var(--console-compact-row-height,36px)]";
  const today = todayIso();
  const yesterday = shiftIso(today, -1);
  const presets = [
    { label: "今日", from: today, to: today, icon: Calendar },
    { label: "昨日", from: yesterday, to: yesterday, icon: Calendar },
    { label: "7天", from: shiftIso(today, -6), to: today, icon: CalendarRange },
    { label: "14天", from: shiftIso(today, -13), to: today, icon: CalendarRange },
  ];

  function setRange(nextStart: string, nextEnd: string) {
    onStartChange(nextStart);
    onEndChange(nextEnd);
  }

  return (
    <div
      className={cn(
        "date-mode-filter flex min-w-0 max-w-full flex-wrap items-center gap-2",
        toolbar && "shrink-0",
        className,
      )}
    >
      <DateRangePicker
        start={start}
        end={end}
        onRangeChange={setRange}
        disabled={disabled}
        isDayDisabled={isDayDisabled}
        className={fieldH}
      />
      <div className={cn("date-mode-filter__presets flex min-w-0 flex-wrap items-center gap-1.5", toolbar && "pl-0.5")}>
        {presets.map(({ label, from, to, icon }) => {
          const active = start === from && end === to;
          return (
            <Button key={label} type="button" variant={active ? "default" : "outline"} size="sm"
              disabled={disabled} aria-pressed={active}
              className={cn(fieldH, "px-2.5")} icon={icon} iconMotion="scale" onClick={() => setRange(from, to)}>
              {label}
            </Button>
          );
        })}
      </div>
    </div>
  );
}
