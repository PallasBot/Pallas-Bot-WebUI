import { useSyncExternalStore } from "react";
import { Check, CircleX, TriangleAlert, X } from "lucide-react";
import { createPortal } from "react-dom";
import {
  dismissConsoleToast,
  getConsoleToastItems,
  pauseConsoleToast,
  resumeConsoleToast,
  subscribeConsoleToast,
} from "@/utils/consoleToast";

export default function ConsoleToastHost() {
  const items = useSyncExternalStore(subscribeConsoleToast, getConsoleToastItems);
  if (typeof document === "undefined") return null;

  return createPortal(
    <>
      <div className="sr-only" aria-live="polite" aria-atomic="false" aria-relevant="additions">
        {items.map((item) => <div key={item.id}>{item.message}</div>)}
      </div>
      <div className="console-toast-host">
        {items.map((item) => (
          <div key={item.id} className={`console-toast console-toast--${item.level}`}
            onPointerEnter={event => { if (item.action && event.pointerType === "mouse") pauseConsoleToast(item.id, "pointer"); }}
            onPointerLeave={event => { if (item.action && event.pointerType === "mouse") resumeConsoleToast(item.id, "pointer"); }}
            onFocusCapture={() => { if (item.action) pauseConsoleToast(item.id, "focus"); }}
            onBlurCapture={event => { if (item.action && !event.currentTarget.contains(event.relatedTarget)) resumeConsoleToast(item.id, "focus"); }}>
            <span className="console-toast__icon" aria-hidden="true">
              {item.level === "ok" ? <Check size={11} strokeWidth={2.5} />
                : item.level === "warn" ? <TriangleAlert size={17} /> : <CircleX size={17} />}
            </span>
            <span className="console-toast__msg">{item.message}</span>
            {item.action ? <button type="button" className="console-toast__action" onClick={() => {
              const action = item.action;
              dismissConsoleToast(item.id);
              void action?.onClick();
            }}>{item.action.label}</button> : null}
            <button
              type="button"
              className="console-toast__close"
              aria-label="关闭提示"
              onClick={() => dismissConsoleToast(item.id)}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </>,
    document.body,
  );
}
