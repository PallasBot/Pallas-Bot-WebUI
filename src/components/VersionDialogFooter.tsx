import type { ReactNode } from "react";
import { DialogFooter } from "@/components/ui/dialog";

export default function VersionDialogFooter({ details, children }: { details: ReactNode; children: ReactNode }) {
  return (
    <DialogFooter className="version-select-dialog__footer shrink-0 flex-col items-stretch gap-3 border-t border-t-[var(--surface-divider)] px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center">
      <div className="min-w-0 sm:flex-1 sm:basis-52">{details}</div>
      <div className="version-select-dialog__actions flex min-w-0 flex-row items-center justify-end gap-2">
        {children}
      </div>
    </DialogFooter>
  );
}
