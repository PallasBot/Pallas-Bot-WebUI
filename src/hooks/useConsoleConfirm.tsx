import { useCallback, useLayoutEffect, useRef, useState } from "react";
import ConsoleConfirmModal from "@/components/ConsoleConfirmModal";

export type ConsoleConfirmOptions = {
  title: string;
  subtitle: string;
  warnings?: string[];
  details?: string[];
  confirmLabel?: string;
  hideConfirmIcon?: boolean;
  confirmVariant?: "destructive" | "default";
};

type Request = {
  options: ConsoleConfirmOptions;
  trigger: HTMLElement | null;
  resolve: (accepted: boolean) => void;
};

/** Promise 确认框；须在组件树中渲染返回的 confirmDialog。 */
export function useConsoleConfirm() {
  const [dialog, setDialog] = useState<{ request: Request; open: boolean } | null>(null);
  const pending = useRef<Request | null>(null);

  useLayoutEffect(() => () => {
    const request = pending.current;
    pending.current = null;
    request?.resolve(false);
  }, []);

  const finish = useCallback((request: Request, accepted: boolean) => {
    if (pending.current !== request) return;
    pending.current = null;
    // 接受后不保留退出动画，让页面立即接管进度；取消保留短暂淡出。
    setDialog(accepted ? null : { request, open: false });
    request.resolve(accepted);
  }, []);

  const confirm = useCallback((options: ConsoleConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      const previous = pending.current;
      const active = document.activeElement;
      const trigger = previous ? previous.trigger : active instanceof HTMLElement ? active : null;
      const request = { options, trigger, resolve };
      pending.current = request;
      previous?.resolve(false);
      setDialog({ request, open: true });
    });
  }, []);

  const confirmDialog = dialog ? (
    <ConsoleConfirmModal
      {...dialog.request.options}
      open={dialog.open}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        // 不抢另一确认框、下一个页面或操作结果已设置的焦点。
        if (pending.current || document.activeElement !== document.body) return;
        const target = dialog.request.trigger;
        if (target?.isConnected) target.focus({ preventScroll: true });
      }}
      onClose={() => finish(dialog.request, false)}
      onConfirm={() => finish(dialog.request, true)}
    />
  ) : null;

  return { confirm, confirmDialog };
}
