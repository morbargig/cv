import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { mountCv } from '../src/cv';
vi.mock('../src/mobile-pdf', () => ({ renderMobilePdf: vi.fn() }));
import { ENGLISH_FALLBACK } from '../src/config';
let root: HTMLElement;
let controller: AbortController;
let requests: { url: string; resolve: (value: unknown) => void }[];
beforeEach(() => {
  document.body.innerHTML = '<header class="site-header"></header><main></main>';
  root = document.querySelector('main')!;
  controller = new AbortController(); requests = [];
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  vi.stubGlobal('fetch', vi.fn((url: string) => new Promise(resolve => requests.push({ url, resolve }))));
  vi.stubGlobal('URL', class extends URL { static createObjectURL = vi.fn(() => 'blob:cv-test'); static revokeObjectURL = vi.fn(); });
});
afterEach(() => { controller.abort(); vi.unstubAllGlobals(); });
const select = (version: string) => root.querySelector<HTMLButtonElement>(`[data-version="${version}"]`)!.click();
const doc = { content: btoa('%PDF-1.7\n') };
const response = (value: unknown) => ({ ok: true, json: async () => value });

test('public page has one PDF link, separate language buttons, and an English fallback', () => {
  mountCv(root, controller.signal);
  expect(root.querySelectorAll('.version-tabs button')).toHaveLength(3);
  expect(root.querySelectorAll('a')).toHaveLength(1);
  expect(root.querySelector('a')!.href).toBe(ENGLISH_FALLBACK);
  expect(root.querySelector('iframe')!.src).toContain('view=FitH&zoom=page-width');
  expect(requests[0].url).toMatch(/files\/english.json$/);
});
test('selection ignores stale responses and caches only the requested slot', async () => {
  mountCv(root, controller.signal); select('hebrew');
  expect(requests.map(r => r.url.split('/').at(-1))).toEqual(['english.json', 'hebrew.json']);
  requests[1].resolve(response(doc));
  await vi.waitFor(() => expect(root.querySelector('iframe')!.src).toContain('blob:cv-test'));
  requests[0].resolve(response(null)); await Promise.resolve(); await Promise.resolve();
  expect(root.querySelector('h2')!.textContent).toBe('Hebrew CV');
  select('hebrew'); expect(requests).toHaveLength(2);
});
test('returning to a cached version ignores an aborted request failure', async () => {
  mountCv(root, controller.signal); requests[0].resolve(response(doc));
  await vi.waitFor(() => expect(root.querySelector('.viewer-status')!.hasAttribute('hidden')).toBe(true));
  select('linkedin'); select('english'); requests[1].resolve({ ok: false });
  await Promise.resolve(); await Promise.resolve();
  expect(root.querySelector('.viewer-status')!.hasAttribute('hidden')).toBe(true);
  expect(root.querySelector('iframe')).not.toBeNull();
});
test('missing versions have no open link or stale English PDF', async () => {
  mountCv(root, controller.signal); select('hebrew'); requests[1].resolve(response(null));
  await vi.waitFor(() => expect(root.querySelector('.viewer-status')!.hasAttribute('hidden')).toBe(true));
  expect(root.querySelector('iframe')).toBeNull();
  expect(root.querySelector('a')!.hasAttribute('href')).toBe(false);
  expect(root.querySelector('.empty-version')!.hasAttribute('hidden')).toBe(false);
});
test('route cancellation prevents late responses from adding a PDF', async () => {
  mountCv(root, controller.signal); controller.abort(); root.replaceChildren();
  requests[0].resolve(response(doc)); await Promise.resolve(); await Promise.resolve();
  expect(root.children).toHaveLength(0);
});

test('mobile uses the fit-width renderer and aborts it when changing versions', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn() }));
  const { renderMobilePdf } = await import('../src/mobile-pdf');
  vi.mocked(renderMobilePdf).mockClear();
  mountCv(root, controller.signal);
  await vi.waitFor(() => expect(renderMobilePdf).toHaveBeenCalledOnce());
  expect(root.querySelector('iframe')).toBeNull();
  const renderingSignal = vi.mocked(renderMobilePdf).mock.calls[0][2];
  select('hebrew'); expect(renderingSignal.aborted).toBe(true);
});
