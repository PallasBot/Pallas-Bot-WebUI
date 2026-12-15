import { ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";

export default function ObservationDetailGroup({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <details className="ai-observation-detail group" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="ai-observation-detail__toggle">
        <span className="min-w-0">
          <span className="block text-sm font-semibold">{title}</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">{description}</span>
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
      </summary>
      {open ? <div className="space-y-3 p-2 pt-0 sm:p-3 sm:pt-0">{children}</div> : null}
    </details>
  );
}
