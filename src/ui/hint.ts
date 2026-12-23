/** The pending take-away of each hint: a second one put in its place is not cut short by the first one's. */
const pending = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();

/** Take the hint away now. */
export function clearHint(el: HTMLElement) {
  clearTimeout(pending.get(el));
  el.classList.remove('on');
}

/** Put a line in the hint's place for `ms`, then take it away. */
export function flashHint(el: HTMLElement, text: string, ms: number) {
  clearHint(el);
  el.textContent = text;
  el.classList.add('on');
  pending.set(el, setTimeout(() => clearHint(el), ms));
}
