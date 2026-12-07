import { beforeEach, expect, test, vi } from 'vitest';
const state = vi.hoisted(() => ({ session: { ready: Promise.resolve(), owner: null as any, subscribe: vi.fn(), login: vi.fn() }, mountEditor: vi.fn() }));
vi.mock('../src/admin/auth', () => ({ session: state.session }));
vi.mock('../src/admin/editor', () => ({ mountEditor: state.mountEditor }));
import { mountAdmin } from '../src/admin/admin';
beforeEach(() => { vi.clearAllMocks(); state.session.owner = null; state.session.ready = Promise.resolve(); document.body.innerHTML = '<main></main>'; history.replaceState(null, '', '#/admin/edit'); });

test('signed-out editor URLs redirect to login without mounting editor controls', async () => {
  await mountAdmin(document.querySelector('main')!, new AbortController().signal);
  expect(location.hash).toBe('#/admin/login');
  expect(document.querySelector('button')!.textContent).toBe('Sign in with Google');
  expect(document.querySelector('input[type=file]')).toBeNull();
  expect(state.mountEditor).not.toHaveBeenCalled();
});
test('cancelling a route while authentication is pending cannot mount an editor', async () => {
  let ready!: () => void; state.session.ready = new Promise(resolve => { ready = resolve; });
  const controller = new AbortController(); const root = document.querySelector('main')!;
  const pending = mountAdmin(root, controller.signal); controller.abort(); ready(); await pending;
  expect(root.children).toHaveLength(0); expect(state.mountEditor).not.toHaveBeenCalled();
});
test('owner sessions load the editor, then redirect when access is revoked', async () => {
  state.session.owner = { uid: 'owner' };
  await mountAdmin(document.querySelector('main')!, new AbortController().signal);
  expect(state.mountEditor).toHaveBeenCalledOnce();
  state.session.subscribe.mock.calls[0][0](null);
  expect(location.hash).toBe('#/admin/login');
});
