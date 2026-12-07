import { getDocument, GlobalWorkerOptions, type RenderTask } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = workerUrl;

/** Render only nearby pages, fitting their actual PDF dimensions to the device width. */
export async function renderMobilePdf(container: HTMLElement, url: string, signal: AbortSignal, onError: () => void): Promise<void> {
  if (signal.aborted) return;
  const support = new URL(`${import.meta.env.BASE_URL}pdf/`, location.href);
  const loading = getDocument({
    url, cMapUrl: new URL('cmaps/', support).href, cMapPacked: true,
    standardFontDataUrl: new URL('standard_fonts/', support).href,
    wasmUrl: new URL('wasm/', support).href,
  });
  const tasks = new Set<RenderTask>();
  const visible = new Set<number>();
  let intersection: IntersectionObserver | undefined;
  let resize: ResizeObserver | undefined;
  signal.addEventListener('abort', () => {
    intersection?.disconnect(); resize?.disconnect();
    tasks.forEach(task => task.cancel());
    void loading.destroy();
  }, { once: true });
  const pdf = await loading.promise;
  if (signal.aborted) return;
  const pages = Array.from({ length: pdf.numPages }, (_, index) => {
    const holder = document.createElement('section');
    holder.className = 'pdf-page';
    holder.style.aspectRatio = '210 / 297';
    holder.setAttribute('aria-label', `CV page ${index + 1} of ${pdf.numPages}`);
    container.append(holder);
    return { holder, width: 0, requestedWidth: 0, drawing: false };
  });
  const draw = async (index: number) => {
    const state = pages[index];
    state.requestedWidth = container.clientWidth;
    if (state.drawing || !state.requestedWidth) return;
    state.drawing = true;
    try {
      const page = await pdf.getPage(index + 1);
      while (!signal.aborted && state.width !== state.requestedWidth) {
        const width = state.requestedWidth;
        const native = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: width / native.width });
        // Keep phone rendering sharp without allocating huge canvases for unusual PDFs.
        const density = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(8_000_000 / (viewport.width * viewport.height)));
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width * density);
        canvas.height = Math.ceil(viewport.height * density);
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', `CV page ${index + 1} of ${pdf.numPages}. Use Open PDF for the original document.`);
        state.holder.style.aspectRatio = `${native.width} / ${native.height}`;
        state.holder.replaceChildren(canvas);
        const task = page.render({ canvas, viewport, transform: [density, 0, 0, density, 0, 0] });
        tasks.add(task);
        try { await task.promise; } finally { tasks.delete(task); }
        state.width = width;
      }
    } catch { if (!signal.aborted) onError(); }
    finally { state.drawing = false; }
  };
  if (typeof IntersectionObserver !== 'undefined') {
    intersection = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        const index = pages.findIndex(page => page.holder === entry.target);
        if (entry.isIntersecting) { visible.add(index); void draw(index); }
        else visible.delete(index);
      });
    }, { root: container, rootMargin: '400px 0px' });
    pages.forEach(page => intersection!.observe(page.holder));
  } else {
    pages.forEach((_, index) => { visible.add(index); void draw(index); });
  }
  if (typeof ResizeObserver !== 'undefined') {
    resize = new ResizeObserver(() => visible.forEach(index => void draw(index)));
    resize.observe(container);
  }
  // Paint the first page immediately; remaining pages load as they approach the viewport.
  visible.add(0);
  await draw(0);
}
