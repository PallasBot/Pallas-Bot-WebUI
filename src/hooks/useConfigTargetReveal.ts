import { createContext, useContext, useEffect, type RefObject } from "react";
import { scrollShellMainToElement, shellMainScrollRoot } from "@/utils/preserveShellScroll";

export type ConfigTarget = { field: string; anchor: string; visit: string };
export const ConfigTargetContext = createContext<ConfigTarget>({ field: "", anchor: "", visit: "" });
export const useConfigTarget = () => useContext(ConfigTargetContext);

export function configTarget(search: string, hash = "", visit = ""): ConfigTarget {
  let anchor = "";
  try { anchor = decodeURIComponent(hash.replace(/^#/, "")); } catch { /* Ignore malformed legacy anchors. */ }
  return { field: new URLSearchParams(search).get("field") ?? "", anchor, visit };
}

function scrollTarget(target: HTMLElement) {
  const modalBody = target.closest<HTMLElement>(".plugin-config-dialog__bd");
  if (modalBody) {
    const top = target.getBoundingClientRect().top - modalBody.getBoundingClientRect().top + modalBody.scrollTop;
    const center = Math.max(0, (modalBody.clientHeight - target.offsetHeight) / 2);
    modalBody.scrollTop = Math.max(0, top - center);
    return;
  }
  if (shellMainScrollRoot().contains(target)) scrollShellMainToElement(target, { align: "center" });
}

/** Reveal the selected field after the route and its data/sections mount. Never focus an input. */
export function useConfigTargetReveal(rootRef: RefObject<HTMLElement | null>, { field, anchor, visit }: ConfigTarget, enabled = true) {
  useEffect(() => {
    if (!enabled || (!field && !anchor)) return;
    const root = rootRef.current;
    if (!root) return;
    let active = true;
    let found: HTMLElement | null = null;
    let frame = 0;
    let clearTimer = 0;
    const clear = () => {
      found?.removeAttribute("data-config-search-highlight");
      found = null;
    };
    const reveal = (target: HTMLElement) => {
      if (!active || found) return;
      // Native details contain their children even while closed.
      for (let parent = target.closest("details"); parent; parent = parent.parentElement?.closest("details") ?? null) {
        parent.open = true;
      }
      found = target.closest<HTMLElement>(".plugin-config-form-item") ?? target;
      if (field) found.setAttribute("data-config-search-highlight", "");
      observer.disconnect();
      cancelAnimationFrame(frame);
      // Wait one paint for a newly opened section and the navigation dialog to settle.
      frame = requestAnimationFrame(() => {
        if (!active || !found) return;
        scrollTarget(found);
        if (field) clearTimer = window.setTimeout(clear, 3200);
      });
    };
    const findField = () => field
      ? [root, ...root.querySelectorAll<HTMLElement>("[data-config-field]")].find(node => node.dataset.configField === field)
      : undefined;
    const findFallback = () => {
      const group = field && Array.from(root.querySelectorAll<HTMLElement>("[data-config-search-fields]"))
        .find(node => node.dataset.configSearchFields?.split(" ").includes(field));
      const byAnchor = anchor && Array.from(root.querySelectorAll<HTMLElement>("[id]"))
        .find(node => node.id === anchor || node.id === `llm-group-${anchor}`);
      return group || byAnchor || undefined;
    };
    const inspect = () => {
      if (!active || found) return;
      const target = findField() ?? (!field ? findFallback() : undefined);
      if (target) reveal(target);
    };
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(inspect);
    });
    observer.observe(root, { childList: true, subtree: true });
    inspect();
    // A field can be unavailable because its master switch or another dependency is off.
    // Reveal only a known containing group/anchor in that case, never alter configuration.
    const fallbackTimer = window.setTimeout(() => {
      if (!found) {
        const target = findField() ?? findFallback();
        if (target) reveal(target);
      }
    }, 1500);
    const stopTimer = window.setTimeout(() => observer.disconnect(), 8000);
    return () => {
      active = false;
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.clearTimeout(clearTimer);
      window.clearTimeout(fallbackTimer);
      window.clearTimeout(stopTimer);
      clear();
    };
  }, [rootRef, field, anchor, visit, enabled]);
}
