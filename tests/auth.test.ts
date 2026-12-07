import { beforeEach, expect, test, vi } from 'vitest';
const api = vi.hoisted(() => ({
  auth: { currentUser: null as any }, listener: null as any, error: null as any,
  token: vi.fn(), popup: vi.fn(), signOut: vi.fn(),
}));
vi.mock('firebase/app', () => ({ getApps: () => [{}], getApp: () => ({}) }));
vi.mock('firebase/auth', () => ({
  getAuth: () => api.auth, onIdTokenChanged: (_auth: unknown, callback: unknown, error: unknown) => { api.listener = callback; api.error = error; },
  getIdTokenResult: api.token, signInWithPopup: api.popup, signOut: api.signOut,
  setPersistence: vi.fn(), browserSessionPersistence: {},
  GoogleAuthProvider: class { setCustomParameters() {} },
}));
const owner = { uid: 'owner', email: 'morbargig@gmail.com', emailVerified: true, providerData: [{ providerId: 'google.com' }] };
const claims = { email: owner.email, email_verified: true, firebase: { sign_in_provider: 'google.com' } };
beforeEach(() => { vi.resetModules(); vi.clearAllMocks(); api.auth.currentUser = null; api.token.mockResolvedValue({ claims }); });

test('owner access waits for authentication; invalid token providers revoke it', async () => {
  const { session } = await import('../src/admin/auth');
  expect(() => session.requireOwner()).toThrow();
  api.auth.currentUser = owner; await api.listener(owner); await session.ready;
  expect(session.requireOwner()).toEqual(owner);
  api.token.mockResolvedValue({ claims: { ...claims, firebase: { sign_in_provider: 'password' } } });
  await api.listener(owner); expect(session.owner).toBeNull();
  expect(() => session.requireOwner()).toThrow();
});
test('stale token validation cannot restore access after sign-out', async () => {
  const { session } = await import('../src/admin/auth');
  api.auth.currentUser = owner;
  let resolve!: (value: unknown) => void;
  api.token.mockReturnValue(new Promise(r => { resolve = r; }));
  const pending = api.listener(owner);
  api.auth.currentUser = null; await api.listener(null);
  resolve({ claims }); await pending;
  expect(session.owner).toBeNull();
});
test('Google popup results are rejected when token email or provider is wrong', async () => {
  const { session } = await import('../src/admin/auth');
  api.auth.currentUser = owner; api.popup.mockResolvedValue({ user: owner });
  api.token.mockResolvedValue({ claims: { ...claims, email: 'other@gmail.com' } });
  await expect(session.login()).rejects.toThrow(/Only the verified owner/);
  expect(api.signOut).toHaveBeenCalledOnce(); expect(session.owner).toBeNull();
});
test('token errors fail closed and unsubscribe removes route observers', async () => {
  const { session } = await import('../src/admin/auth');
  const signal = new AbortController(); const listener = vi.fn();
  session.subscribe(listener, signal.signal); signal.abort();
  api.auth.currentUser = owner; api.token.mockRejectedValue(new Error('network'));
  await api.listener(owner); await session.ready;
  expect(session.owner).toBeNull(); expect(listener).not.toHaveBeenCalled();
});

test('subscription errors cannot be undone by an older token check', async () => {
  const { session } = await import('../src/admin/auth');
  api.auth.currentUser = owner;
  let resolve!: (value: unknown) => void;
  api.token.mockReturnValue(new Promise(r => { resolve = r; }));
  const pending = api.listener(owner); api.error(); await session.ready;
  resolve({ claims }); await pending;
  expect(session.owner).toBeNull();
});
