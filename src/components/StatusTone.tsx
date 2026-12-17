import type { ReactNode } from "react";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import "@/styles/status-pending.css";

type Tone = "ok" | "off" | "pending";
type StatusToneProps = Omit<BadgeProps, "variant"> & {
  pending?: boolean;
  ok?: boolean;
  pendingLabel?: string;
  okLabel?: string;
  offLabel?: string;
  showDot?: boolean;
  presentation?: "badge" | "outline";
};

/** 正常连接可轻量展示；探测和异常仍保留标签，不与已连接混淆。 */
export default function StatusTone({
  pending = false,
  ok = false,
  pendingLabel = "探测中",
  okLabel = "已连接",
  offLabel = "未连接",
  showDot = false,
  presentation = "badge",
  size = "regular",
  className,
  ...props
}: StatusToneProps) {
  const tone: Tone = pending ? "pending" : ok ? "ok" : "off";
  const label: ReactNode = pending ? pendingLabel : ok ? okLabel : offLabel;
  const outlined = presentation === "outline";
  const connectedOutline = outlined && tone === "ok";
  return (
    <Badge
      variant={tone === "ok" ? (outlined ? "outline" : "success") : tone === "pending" ? "pending" : outlined ? "warn" : "neutral"}
      size={size}
      className={cn(
        "status-tone",
        connectedOutline && "status-tone--connected",
        tone === "pending" && "status-tone--pending",
        className,
      )}
      aria-busy={pending || undefined}
      aria-label={typeof label === "string" ? label : undefined}
      {...props}
    >
      {tone === "pending" || ((showDot || outlined) && tone === "ok") ? (
        <span className="status-tone__dot" aria-hidden />
      ) : null}
      {label}
    </Badge>
  );
}
