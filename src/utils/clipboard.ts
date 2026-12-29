/** 写入系统剪贴板；失败时回退 execCommand。 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  const payload = String(text ?? "");
  if (!payload.trim()) return false;
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(payload);
      return true;
    } catch {
      /* fallback */
    }
  }
  if (typeof document === "undefined") return false;
  const ta = document.createElement("textarea");
  const previouslyFocused = document.activeElement;
  try {
    ta.value = payload;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, payload.length);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    ta.remove();
    if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus({ preventScroll: true });
  }
}
