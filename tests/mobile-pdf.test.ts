import { afterEach, beforeEach, expect, test, vi } from 'vitest';
const api = vi.hoisted(() => ({ render: vi.fn(), destroy: vi.fn(), getDocument: vi.fn() }));
vi.mock('pdfjs-dist/legacy/build/pdf.mjs', () => ({ getDocument: api.getDocument, GlobalWorkerOptions: {} }));
import { renderMobilePdf } from '../src/mobile-pdf';
let width: number;
let resize: () => void;
let container: HTMLElement;
let controller: AbortController;
beforeEach(() => {
  vi.clearAllMocks(); width = 390;
  document.body.innerHTML = '<div class="document-view"></div>';
  container = document.querySelector('div')!;
  Object.defineProperty(container, 'clientWidth', { get: () => width });
  vi.stubGlobal('devicePixelRatio', 2);
  vi.stubGlobal('IntersectionObserver', undefined);
  vi.stubGlobal('ResizeObserver', class { constructor(callback: () => void) { resize = callback; } observe() {} disconnect() {} });
  api.render.mockReturnValue({ promise: Promise.resolve(), cancel: vi.fn() });
  api.getDocument.mockReturnValue({ destroy: api.destroy, promise: Promise.resolve({
    numPages: 1, getPage: async () => ({ getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale }), render: api.render }),
  }) });
  controller = new AbortController();
});
afterEach(() => { controller.abort(); vi.unstubAllGlobals(); });
test('a full PDF page is scaled to device width with a sharp HiDPI canvas', async () => {
  await renderMobilePdf(container, 'blob:pdf', controller.signal, vi.fn());
  const { canvas, viewport } = api.render.mock.calls[0][0];
  expect(viewport.width).toBe(390); expect(viewport.height).toBe(520);
  expect(canvas.width).toBe(780); expect(canvas.height).toBe(1040);
  expect(container.querySelectorAll('canvas')).toHaveLength(1);
});
test('orientation/container width changes recalculate the PDF scale', async () => {
  await renderMobilePdf(container, 'blob:pdf', controller.signal, vi.fn());
  width = 320; resize();
  await vi.waitFor(() => expect(api.render).toHaveBeenCalledTimes(2));
  expect(api.render.mock.calls[1][0].viewport.width).toBe(320);
});
test('changing version or route destroys the old PDF loading task', async () => {
  await renderMobilePdf(container, 'blob:pdf', controller.signal, vi.fn());
  controller.abort(); expect(api.destroy).toHaveBeenCalledOnce();
});
