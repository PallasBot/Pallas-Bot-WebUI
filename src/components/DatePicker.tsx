import { useMemo, useState, useSyncExternalStore } from "react";
import { format, parse, isValid } from "date-fns";
import { Calendar as CalendarIcon, ChevronDown } from "lucide-react";
import { zhCN } from "date-fns/locale";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function parseIsoDate(value: string): Date | undefined {
  if (!value || value.length < 10) return undefined;
  const d = parse(value.slice(0, 10), "yyyy-MM-dd", new Date());
  return isValid(d) ? d : undefined;
}

type Props = {
  value: string;
  onValueChange: (iso: string) => void;
  className?: string;
  ariaLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  /** 返回 true 的日期不可选（仍可浏览月份） */
  isDayDisabled?: (iso: string) => boolean;
};

/** 日期选择：Popover + Calendar，对外出参仍为 yyyy-MM-dd。 */
export default function DatePicker({
  value,
  onValueChange,
  className,
  ariaLabel,
  placeholder = "选择日期",
  disabled = false,
  isDayDisabled,
}: Props) {
  const [open, setOpen] = useState(false);
  const selected = useMemo(() => parseIsoDate(value), [value]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          aria-label={ariaLabel}
          className={cn(
            "charts-page__date-inp inline-flex items-center justify-start text-left font-normal leading-none",
            "h-[var(--ui-ctrl-height,38px)] min-w-[9.5rem] px-3 py-0",
            "border-[var(--control-edge)] bg-[var(--control-bg)] shadow-[var(--control-shadow)] hover:bg-[color-mix(in_srgb,var(--text)_4%,var(--control-bg))]",
            !selected && "text-muted-foreground text-[length:var(--console-control-font-size,14px)]",
            className,
          )}
        >
          <CalendarIcon className="mr-2 h-4 w-4 shrink-0 self-center opacity-70" />
          {selected ? (
            <span className="leading-[1.25] text-[length:var(--console-control-font-size,14px)] font-normal">
              {format(selected, "yyyy-MM-dd")}
            </span>
          ) : (
            <span className="leading-[1.25] text-[length:var(--console-control-font-size,14px)] font-normal">
              {placeholder}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start" side="bottom" sideOffset={8}>
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={selected}
          disabled={
            isDayDisabled
              ? (date) => isDayDisabled(format(date, "yyyy-MM-dd"))
              : undefined
          }
          onSelect={(date) => {
            if (!date) return;
            onValueChange(format(date, "yyyy-MM-dd"));
            setOpen(false);
          }}
          initialFocus
        />
      </PopoverContent>
    </Popover>
  );
}

const WIDE_CALENDAR = "(min-width: 680px)";

function subscribeCalendarWidth(onChange: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const media = window.matchMedia(WIDE_CALENDAR);
  if (typeof media.addEventListener !== "function") return () => {};
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function isWideCalendar() {
  return typeof window.matchMedia === "function" && window.matchMedia(WIDE_CALENDAR).matches;
}

type DateRangePickerProps = Pick<Props, "className" | "disabled" | "isDayDisabled"> & {
  start: string;
  end: string;
  onRangeChange: (start: string, end: string) => void;
};

/** 先选两个端点，再一次提交范围；关闭未选完的日历不会改查询。 */
export function DateRangePicker({ start, end, onRangeChange, className, disabled, isDayDisabled }: DateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<Date>();
  const wide = useSyncExternalStore(subscribeCalendarWidth, isWideCalendar, () => false);
  const from = parseIsoDate(start);
  const to = parseIsoDate(end);
  const label = from && to && start !== end
    ? `${format(from, "yyyy-MM-dd")} → ${format(to, from.getFullYear() === to.getFullYear() ? "MM-dd" : "yyyy-MM-dd")}`
    : from ? format(from, "yyyy-MM-dd") : to ? format(to, "yyyy-MM-dd") : "选择日期范围";
  const single = from ?? to;
  const compactLabel = from && to && start !== end
    ? (from.getFullYear() === to.getFullYear() && from.getFullYear() === new Date().getFullYear()
      ? `${format(from, "MM-dd")}→${format(to, "MM-dd")}` : label)
    : single?.getFullYear() === new Date().getFullYear() ? format(single, "MM-dd") : label;
  const selected = anchor ? { from: anchor } : from || to ? { from: from ?? to, to } : undefined;

  function updateOpen(value: boolean) {
    setOpen(value);
    setAnchor(undefined);
  }

  return (
    <Popover open={open} onOpenChange={updateOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          aria-label={`选择日期范围：${from && to && start !== end ? `${start} 至 ${end}` : label}`}
          title={label}
          className={cn(
            "charts-page__date-inp inline-flex w-fit max-w-full items-center justify-start gap-2 px-2.5 py-0 text-left font-normal",
            className,
          )}
        >
          <CalendarIcon className="shrink-0 text-muted-foreground" aria-hidden />
          <span className="date-range-label truncate tabular-nums">{label}</span>
          <span className="date-range-label--compact hidden truncate tabular-nums">{compactLabel}</span>
          <ChevronDown className="date-range-chevron ml-auto shrink-0 text-muted-foreground" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        aria-label="日期范围日历"
        className="max-h-[var(--radix-popover-content-available-height)] w-auto max-w-[calc(100vw-16px)] overflow-auto p-0"
        align="start"
        side="bottom"
        sideOffset={8}
        collisionPadding={8}
      >
        <span className="sr-only" aria-live="polite">
          {anchor ? `已选 ${format(anchor, "MM-dd")}，再选一天完成区间` : ""}
        </span>
        <Calendar
          mode="range"
          locale={zhCN}
          labels={{ labelPrevious: () => "上个月", labelNext: () => "下个月" }}
          components={{
            DayContent: ({ date }) => (
              <>
                <span aria-hidden>{date.getDate()}</span>
                <span className="sr-only">{format(date, "yyyy-MM-dd")}</span>
              </>
            ),
          }}
          numberOfMonths={wide ? 2 : 1}
          defaultMonth={from ?? to}
          selected={selected}
          showOutsideDays={false}
          className="!m-0"
          disabled={isDayDisabled ? (day) => isDayDisabled(format(day, "yyyy-MM-dd")) : undefined}
          classNames={{
            row: "mt-1 flex w-full",
            head_cell: "w-9 rounded-md text-[0.8rem] font-normal text-muted-foreground max-[360px]:w-8",
            cell: "relative h-9 w-9 p-0 text-center text-sm focus-within:z-20 max-[360px]:w-8",
            day: cn(buttonVariants({ variant: "ghost" }), "h-9 min-h-9 w-9 p-0 font-normal aria-selected:opacity-100 max-[360px]:w-8"),
            day_range_start: "!bg-[var(--accent)] !text-[var(--accent-contrast,#fff)]",
            day_range_end: "!bg-[var(--accent)] !text-[var(--accent-contrast,#fff)]",
            day_range_middle: "!rounded-none !bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] !text-foreground",
          }}
          onDayClick={(day) => {
            if (!anchor) {
              setAnchor(day);
              return;
            }
            const [a, b] = [format(anchor, "yyyy-MM-dd"), format(day, "yyyy-MM-dd")].sort();
            onRangeChange(a, b);
            updateOpen(false);
          }}
          initialFocus
        />
      </PopoverContent>
    </Popover>
  );
}
