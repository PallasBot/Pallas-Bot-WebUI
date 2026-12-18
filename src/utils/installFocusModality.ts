/** Text fields can match :focus-visible even after a pointer click.
 * Track only navigation modality, so typing in a clicked field retains its
 * single focused border while Tab navigation still receives a clear outline.
 */
export function installFocusModality(doc: Document = document) {
  const root = doc.documentElement;
  const pointer = () => { root.dataset.consoleFocus = "pointer"; };
  const keyboard = (event: KeyboardEvent) => {
    const target = event.target;
    const editing = target instanceof Element && (
      target.matches("input, textarea, select") || target.closest('[contenteditable="true"]')
    );
    if (event.key === "Tab" || (!editing && [
      "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "Enter", " ",
    ].includes(event.key))) {
      delete root.dataset.consoleFocus;
    }
  };
  doc.addEventListener("pointerdown", pointer, true);
  doc.addEventListener("keydown", keyboard, true);
  return () => {
    doc.removeEventListener("pointerdown", pointer, true);
    doc.removeEventListener("keydown", keyboard, true);
    delete root.dataset.consoleFocus;
  };
}
