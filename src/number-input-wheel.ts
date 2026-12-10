/** Focused numeric fields share one explicit wheel contract across WebViews. */
export function bindNumberInputWheel(root: HTMLElement): void {
  root.addEventListener("wheel", (event) => {
    const input = event.target;
    if (event.defaultPrevented || !(input instanceof HTMLInputElement)
      || input.type !== "number" || input.ownerDocument.activeElement !== input
      || input.disabled || input.readOnly
      || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey
      || !Number.isFinite(event.deltaY) || event.deltaY === 0
      || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;

    // Suppress native stepping and page scrolling, including at a field boundary.
    event.preventDefault();
    const before = input.value;
    const numericBefore = input.valueAsNumber;
    if (!Number.isFinite(numericBefore) || input.step === "any") return;
    try {
      if (event.deltaY < 0) input.stepUp();
      else input.stepDown();
    } catch {
      input.value = before;
      return;
    }
    if (input.valueAsNumber === numericBefore) {
      input.value = before; // Preserve formatting without a needless commit.
      return;
    }
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, { passive: false });
}
