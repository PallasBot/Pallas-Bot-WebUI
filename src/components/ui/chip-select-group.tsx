import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export type ChipSelectOption = {
  value: string;
  label: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
  title?: string;
};

export function ChipSelectGroup({
  options,
  value,
  onValueChange,
  mode = "single",
  allowEmpty = false,
  showOrderIndex = false,
  ariaLabel,
  ariaLabelledBy,
  ariaDescribedBy,
  className,
}: {
  options: readonly ChipSelectOption[];
  value: readonly string[];
  onValueChange: (value: string[]) => void;
  mode?: "single" | "multiple";
  allowEmpty?: boolean;
  showOrderIndex?: boolean;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  ariaDescribedBy?: string;
  className?: string;
}) {
  const selected = new Set(value);
  const toggle = (option: ChipSelectOption) => {
    if (option.disabled) return;
    if (mode === "single") {
      onValueChange([option.value]);
      return;
    }
    if (selected.has(option.value)) {
      if (!allowEmpty && value.length === 1) return;
      onValueChange(value.filter((item) => item !== option.value));
      return;
    }
    onValueChange([...value, option.value]);
  };

  return (
    <div
      className={cn("flex flex-wrap gap-2", className)}
      role="group"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-describedby={ariaDescribedBy}
    >
      {options.map((option) => {
        const isSelected = selected.has(option.value);
        const orderIndex =
          showOrderIndex && mode === "multiple" && isSelected ? value.indexOf(option.value) + 1 : 0;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={isSelected}
            disabled={option.disabled}
            title={option.title}
            onClick={() => toggle(option)}
            className={cn(
              "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isSelected
                ? "border-primary/35 bg-primary/10 text-primary"
                : "border-pallas-border bg-transparent text-muted-foreground hover:bg-muted/50 hover:text-foreground",
              option.disabled && "cursor-not-allowed opacity-45 hover:bg-transparent hover:text-muted-foreground",
            )}
          >
            {orderIndex > 0 ? (
              <span
                className="inline-grid size-4 shrink-0 place-items-center rounded-full bg-primary/15 text-[10px] font-semibold tabular-nums"
                aria-label={`第 ${orderIndex} 个`}
              >
                {orderIndex}
              </span>
            ) : null}
            {orderIndex === 0 && mode === "single" ? (
              <span
                className={cn(
                  "inline-grid size-3.5 shrink-0 place-items-center rounded-full border",
                  isSelected ? "border-primary bg-primary text-primary-foreground" : "border-current opacity-60",
                )}
                aria-hidden
              >
                {isSelected ? <Check className="size-2.5" strokeWidth={3} /> : null}
              </span>
            ) : null}
            {orderIndex === 0 && mode === "multiple" && isSelected ? (
              <Check className="size-3.5 shrink-0" aria-hidden />
            ) : null}
            {option.icon ? <span className="shrink-0" data-motion-icon-wrapper="" aria-hidden>{option.icon}</span> : null}
            <span className="min-w-0 truncate">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
