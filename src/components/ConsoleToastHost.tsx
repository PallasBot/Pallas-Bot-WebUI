import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  dismissConsoleToast,
  getConsoleToastItems,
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
          <div key={item.id} className={`console-toast console-toast--${item.level}`}>
            <span className="console-toast__msg">{item.message}</span>
            <button
              type="button"
              className="console-toast__close"
              aria-label="关闭提示"
              onClick={() => dismissConsoleToast(item.id)}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </>,
    document.body,
  );
}
