import * as React from "react";

import { cn } from "@/lib/utils";
import { controlFocusClass } from "@/components/ui/input";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {}

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(({ className, autoComplete = "off", ...props }, ref) => {
  return (
    <textarea
      autoComplete={autoComplete}
      className={cn(
        "console-control flex min-h-[80px] w-full rounded-[var(--control-foundation-radius,var(--radius-control,8px))] border border-[var(--control-edge)] bg-[var(--control-bg,hsl(var(--ui-background)))] px-3 py-2 text-[length:var(--console-control-font-size,14px)] font-normal text-[var(--text)] shadow-[var(--control-shadow)] placeholder:text-[length:var(--console-control-font-size,14px)] placeholder:font-normal placeholder:text-[var(--console-placeholder-color)]",
        controlFocusClass,
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      ref={ref}
      {...props}
    />
  );
});
Textarea.displayName = "Textarea";

export { Textarea };
