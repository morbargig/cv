import { session } from './auth';
import { OWNER_EMAIL } from '../pdf';

const loginMessages: Record<string, string> = {
  'auth/popup-closed-by-user': 'Sign-in was cancelled. You can try again.',
  'auth/popup-blocked': 'Allow the Google sign-in popup, then try again.',
  'auth/unauthorized-domain': 'Add this domain to Firebase Authentication’s authorized domains.',
  'auth/operation-not-allowed': 'Enable Google sign-in in Firebase Authentication.',
  'auth/network-request-failed': 'Could not connect to Google sign-in. Check your connection and retry.',
};

export async function mountAdmin(root: HTMLElement, signal: AbortSignal): Promise<void> {
  await session.ready;
  if (signal.aborted) return;
  if (session.owner && location.hash === '#/admin/edit') {
    session.subscribe(owner => { if (!owner && !signal.aborted) location.hash = '/admin/login'; }, signal);
    const { mountEditor } = await import('./editor');
    if (!signal.aborted && session.owner) mountEditor(root, signal);
    return;
  }
  if (session.owner) { location.hash = '/admin/edit'; return; }
  if (location.hash !== '#/admin/login') location.hash = '/admin/login';
  root.innerHTML = `
    <section class="admin-login"><p class="eyebrow">OWNER ACCESS</p><h1>Manage your CVs</h1>
      <p>Sign in with your Google account to manage the English, Hebrew, and LinkedIn PDFs.</p>
      <p class="owner-email">${OWNER_EMAIL}</p><button type="button">Sign in with Google</button>
      <p class="error" role="alert" hidden></p><a class="back" href="#/">← Back to CV</a>
    </section>`;
  const button = root.querySelector<HTMLButtonElement>('button')!;
  const error = root.querySelector<HTMLElement>('[role="alert"]')!;
  button.addEventListener('click', async () => {
    button.disabled = true;
    button.textContent = 'Signing in…';
    error.hidden = true;
    try {
      await session.login();
      if (!signal.aborted) location.hash = '/admin/edit';
    } catch (failure) {
      const value = failure as { code?: string; message?: string };
      error.textContent = loginMessages[value.code ?? ''] ?? (value.code ? 'Google sign-in failed. Please try again.' : value.message ?? 'Sign-in failed.');
      error.hidden = false;
    } finally { button.disabled = false; button.textContent = 'Sign in with Google'; }
  }, { signal });
}
