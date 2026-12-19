import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { AlertTriangle, Check } from "lucide-react";

type Props = {
  open: boolean;
  title: string;
  subtitle: string;
  busy?: boolean;
  error?: string;
  warnings?: string[];
  details?: string[];
  confirmLabel?: string;
  busyLabel?: string;
  hideConfirmIcon?: boolean;
  /** 默认 destructive；重启/停止等用 default */
  confirmVariant?: "destructive" | "default";
  onCloseAutoFocus?: (event: Event) => void;
  onClose: () => void;
  onConfirm: () => void;
};

/** 单次危险操作二级确认（无需列表）。 */
export default function ConsoleConfirmModal({
  open,
  title,
  subtitle,
  busy = false,
  error,
  warnings,
  details,
  confirmLabel,
  busyLabel,
  hideConfirmIcon = false,
  confirmVariant = "destructive",
  onCloseAutoFocus,
  onClose,
  onConfirm,
}: Props) {
  const confirmText = busy ? busyLabel || "处理中…" : confirmLabel || "确认";

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !busy) onClose();
      }}
    >
      <AlertDialogContent className="bg-card" onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2">
              <p>{subtitle}</p>
              {details?.length ? <ul className="divide-y divide-[var(--surface-divider)] rounded-md border border-[var(--foundation-panel-edge)] text-foreground">{details.map((detail, index) => <li key={index} className="px-3 py-2 [overflow-wrap:anywhere]">{detail}</li>)}</ul> : null}
              {warnings?.map((warning, index) => (
                <p key={index} className="alert alert--warn m-0 [overflow-wrap:anywhere]">{warning}</p>
              ))}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>

        {error ? <p className="alert alert--err m-0" role="alert">{error}</p> : null}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>取消</AlertDialogCancel>
          <Button
            type="button"
            size="sm"
            variant={confirmVariant}
            icon={hideConfirmIcon ? undefined : confirmVariant === "destructive" ? AlertTriangle : Check}
            iconMotion="scale"
            disabled={busy}
            onClick={onConfirm}
          >
            {confirmText}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
