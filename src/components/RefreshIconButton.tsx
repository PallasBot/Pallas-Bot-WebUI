import { RefreshCw } from "lucide-react";
import { useRef, useState } from "react";
import { pushConsoleToast } from "@/utils/consoleToast";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** 刷新：走 shadcn Button（扁平），勿再用太鼓的 `.ui-btn` 胶囊。
 * 默认 outline 实体按钮；仅面板标题旁图标刷新可传 `embedded` 用 ghost。
 * 悬停用 `iconMotion="spin"`，忙碌时 `iconBusy` 持续转圈。
 */
export default function RefreshIconButton({
  busy = false,
  disabled = false,
  label = "刷新",
  busyLabel = "刷新中…",
  showLabel = false,
  embedded = false,
  className,
  onClick,
}: {
  busy?: boolean;
  disabled?: boolean;
  label?: string;
  busyLabel?: string;
  showLabel?: boolean;
  /** true：幽灵图标按钮（面板标题栏）；工具条请保持 false（outline 实体） */
  embedded?: boolean;
  className?: string;
  onClick?: () => void | Promise<unknown>;
}) {
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const refreshing = busy || pending;

  function handleClick() {
    if (refreshing || disabled || inFlight.current) return;
    const result = onClick?.();
    if (!result || typeof result.then !== "function") return;
    inFlight.current = true;
    setPending(true);
    void Promise.resolve(result).catch(() => {
      pushConsoleToast("刷新失败，请重试", "err");
    }).finally(() => {
      inFlight.current = false;
      setPending(false);
    });
  }

  return (
    <Button
      type="button"
      variant={embedded ? "ghost" : "outline"}
      size={showLabel ? "sm" : "icon"}
      icon={RefreshCw}
      iconMotion="spin"
      iconBusy={refreshing}
      className={cn(
        "btn-refresh-action shrink-0",
        embedded && "btn-refresh-action--embedded",
        refreshing && "btn-refresh-action--busy",
        !showLabel && "btn-refresh-action--icon-only",
        showLabel && "gap-1.5",
        className,
      )}
      disabled={disabled || refreshing}
      aria-busy={refreshing}
      aria-label={label}
      aria-description={refreshing ? busyLabel : undefined}
      title={refreshing ? busyLabel : label}
      onClick={handleClick}
    >
      {showLabel ? <span className="btn-refresh-action__text">{label}</span> : null}
    </Button>
  );
}
