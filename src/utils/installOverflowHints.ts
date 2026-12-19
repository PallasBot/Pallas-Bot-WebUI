const excluded = 'input,textarea,select,[contenteditable],[title],[role="tooltip"],[data-no-overflow-hint],.sr-only';

function clippedLabel(target: Element) {
  if (!target.isConnected || target.closest(excluded)) return;
  for (let el: Element | null = target; el && el !== document.body; el = el?.parentElement ?? null) {
    if (!(el instanceof HTMLElement) || !el.clientWidth) continue;
    const wide = el.scrollWidth > el.clientWidth;
    const tall = el.scrollHeight > el.clientHeight + 1;
    if (!wide && !tall) continue;
    const style = getComputedStyle(el);
    const clipped = wide && ["hidden", "clip"].includes(style.overflowX)
      && (style.textOverflow === "ellipsis" || style.whiteSpace === "nowrap");
    if (!clipped && !(tall && Number(style.webkitLineClamp) > 0)) continue;
    if (el.querySelector(`${excluded},button,[hidden]`)) return;
    return el;
  }
}

/** Measure only the hovered label, including content mounted in dialog portals. */
export function installOverflowHints() {
  const hint = document.createElement("div");
  hint.className = "console-overflow-hint";
  hint.setAttribute("role", "tooltip");
  let timer: number | undefined;
  let anchor: HTMLElement | undefined;

  function hide() {
    window.clearTimeout(timer);
    anchor = undefined;
    hint.remove();
  }

  function show(target: Element) {
    anchor = clippedLabel(target);
    const text = (anchor?.innerText ?? anchor?.textContent)?.trim();
    if (!anchor || !text) return;
    hint.textContent = text;
    document.body.append(hint);
    const rect = anchor.getBoundingClientRect();
    const left = Math.min(rect.left, document.documentElement.clientWidth - hint.offsetWidth - 8);
    const above = rect.top - hint.offsetHeight - 5;
    const top = above >= 8 ? above : Math.min(rect.bottom + 5, window.innerHeight - hint.offsetHeight - 8);
    hint.style.left = `${Math.max(8, left)}px`;
    hint.style.top = `${Math.max(8, top)}px`;
  }

  function enter(event: Event) {
    const target = event.target;
    if (!(target instanceof Element) || ("pointerType" in event && event.pointerType === "touch")) return;
    if (event.type === "focusin" && !target.matches(":focus-visible")) return;
    window.clearTimeout(timer);
    if (hint.contains(target) || anchor?.contains(target)) return;
    hide();
    timer = window.setTimeout(() => show(target), 250);
  }

  function leave() {
    window.clearTimeout(timer);
    timer = window.setTimeout(hide, 100);
  }

  const controller = new AbortController();
  const options = { capture: true, signal: controller.signal };
  document.addEventListener("pointerover", enter, options);
  document.addEventListener("pointerout", leave, options);
  document.addEventListener("focusin", enter, options);
  document.addEventListener("focusout", hide, options);
  document.addEventListener("pointerdown", (event) => { if (event.target !== hint) hide(); }, options);
  document.addEventListener("keydown", hide, options);
  document.addEventListener("scroll", (event) => { if (event.target !== hint) hide(); }, options);
  window.addEventListener("resize", hide, options);
  return () => { controller.abort(); hide(); };
}
