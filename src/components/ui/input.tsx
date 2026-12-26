import * as React from "react";
import { cn } from "@/lib/utils";
import { useImeTextField } from "@/hooks/useImeText";

/** 轻边 + 软 focus（无 ring / ring-offset），与控制台 `.inp:focus` 一致 */
const controlFocusClass =
  "focus-visible:outline-none focus-visible:border-[color-mix(in_srgb,var(--accent)_16%,var(--control-border))] focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:shadow-[0_0_0_2px_color-mix(in_srgb,var(--accent)_8%,transparent)]";

const textEntryTypes = new Set(["text", "search", "url", "email", "tel", "number", "date", "month", "week", "time", "datetime-local"]);

/** Console settings are not sign-in fields; actual authentication callers opt in explicitly. */
function defaultInputAutoComplete(type: string) {
  return type === "password" ? "new-password" : textEntryTypes.has(type) ? "off" : undefined;
}

const compositionTypes = new Set(["text", "search", "url", "email", "tel", "password"]);

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type = "text", autoComplete, ...props }, ref) => {
    const ime = useImeTextField<HTMLInputElement>(props, compositionTypes.has(type));
    return (
      <input
        type={type}
        autoComplete={autoComplete ?? defaultInputAutoComplete(type)}
        className={cn(
          "console-control flex h-[var(--console-row-height,40px)] min-h-[var(--console-row-height,40px)] w-full rounded-[var(--control-foundation-radius,var(--radius-control,8px))] border border-[var(--control-edge)] bg-[var(--control-bg,hsl(var(--ui-background)))] px-3 py-1.5 text-[length:var(--console-control-font-size,14px)] font-normal text-[var(--text)] shadow-[var(--control-shadow)] file:border-0 file:bg-transparent file:text-[length:var(--console-control-font-size,14px)] file:font-medium placeholder:text-[length:var(--console-control-font-size,14px)] placeholder:font-normal placeholder:text-[var(--console-placeholder-color)]",
          controlFocusClass,
          "disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        ref={ref}
        {...props}
        {...ime}
      />
    );
  },
);
Input.displayName = "Input";

export { Input, controlFocusClass };
