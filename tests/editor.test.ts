import { beforeEach, expect, test, vi } from 'vitest';
const api = vi.hoisted(() => ({
  owner: { uid: 'owner', email: 'morbargig@gmail.com' } as any,
  set: vi.fn(), get: vi.fn(),
}));
vi.mock('../src/admin/auth', () => ({ app: {}, session: {
  get owner() { return api.owner; },
  requireOwner: () => { if (!api.owner) throw new Error('Sign in as the owner'); return api.owner; },
  logout: vi.fn(),
} }));
vi.mock('firebase/database', () => ({
  getDatabase: () => ({}), ref: (_db: unknown, path: string) => path,
  get: api.get, set: api.set, serverTimestamp: () => ({ '.sv': 'timestamp' }),
}));
import { mountEditor, publishPdf } from '../src/admin/editor';
const file = (text = '%PDF-1.7\n') => ({ name: 'CV.pdf', size: text.length, arrayBuffer: vi.fn(async () => new TextEncoder().encode(text).buffer) }) as unknown as File;
beforeEach(() => { vi.clearAllMocks(); api.owner = { uid: 'owner', email: 'morbargig@gmail.com' }; api.set.mockResolvedValue(undefined); api.get.mockResolvedValue({ val: () => null }); });

test('signed-out publishing is denied before reading a file or writing data', async () => {
  api.owner = null; const value = file();
  await expect(publishPdf('english', value)).rejects.toThrow(/Sign in/);
  expect(value.arrayBuffer).not.toHaveBeenCalled(); expect(api.set).not.toHaveBeenCalled();
});
test('sign-out while reading a file prevents the subsequent database write', async () => {
  const value = file(); let finish!: (value: ArrayBuffer) => void;
  vi.mocked(value.arrayBuffer).mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const pending = publishPdf('english', value); api.owner = null;
  finish(new TextEncoder().encode('%PDF-1.7\n').buffer);
  await expect(pending).rejects.toThrow(/Sign in/); expect(api.set).not.toHaveBeenCalled();
});
test('valid uploads target each independent slot atomically with a server timestamp', async () => {
  for (const version of ['english', 'hebrew', 'linkedin'] as const) {
    await publishPdf(version, file());
    expect(api.set).toHaveBeenLastCalledWith(`publicCv/v1/files/${version}`, { name: 'CV.pdf', content: btoa('%PDF-1.7\n'), updatedAt: { '.sv': 'timestamp' } });
  }
});
test('invalid files never replace existing data', async () => {
  await expect(publishPdf('english', file('<html>'))).rejects.toThrow(/not a valid PDF/);
  await expect(publishPdf('english', { ...file(), size: 5 * 1024 * 1024 + 1 } as File)).rejects.toThrow(/5 MB/);
  expect(api.set).not.toHaveBeenCalled();
});
test('dashboard fetches filenames only and renders stored names as text', async () => {
  api.get.mockResolvedValue({ val: () => '<img src=x onerror=alert(1)>' });
  document.body.innerHTML = '<main></main>';
  const controller = new AbortController(); mountEditor(document.querySelector('main')!, controller.signal);
  await vi.waitFor(() => expect(document.querySelector('.filename')!.textContent).toBe('<img src=x onerror=alert(1)>'));
  expect(document.querySelector('img')).toBeNull();
  expect(api.get.mock.calls.map(call => call[0])).toEqual(['publicCv/v1/files/english/name', 'publicCv/v1/files/hebrew/name', 'publicCv/v1/files/linkedin/name']);
  controller.abort();
});
