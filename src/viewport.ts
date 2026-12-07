/** Fill the browser space below the PDF toolbar, including mobile browser resizing. */
export function fitViewport(element: HTMLElement, signal: AbortSignal): void {
  let frame = 0;
  let height = 0;
  const resize = () => {
    const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
    const top = element.getBoundingClientRect().top + window.scrollY;
    const next = Math.max(160, Math.floor(viewportHeight - top - 12));
    if (next !== height) element.style.height = `${height = next}px`;
  };
  const schedule = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(resize);
  };
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
  for (const target of [element.closest('main'), document.querySelector('.site-header')]) {
    if (target) observer?.observe(target);
  }
  window.addEventListener('resize', schedule, { signal });
  window.visualViewport?.addEventListener('resize', schedule, { signal });
  signal.addEventListener('abort', () => { cancelAnimationFrame(frame); observer?.disconnect(); }, { once: true });
  schedule();
}
