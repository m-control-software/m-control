/** Cuts a name in the middle until it fits its `.clip` box, as the mockup does. */
export function fitMiddle(el: HTMLElement, full: string): void {
  const box = el.closest('.clip');
  if (!box) return;
  el.textContent = full;
  const right = box.getBoundingClientRect().right + 0.3;
  for (let n = full.length; n > 8; ) {
    if (el.getBoundingClientRect().right <= right) return;
    n--;
    el.textContent = `${full.slice(0, Math.ceil(n * 0.58))}…${full.slice(-Math.floor(n * 0.42))}`;
  }
}
