import { get, getDatabase, ref, serverTimestamp, set } from 'firebase/database';
import { app, session } from './auth';
import { DOCUMENT_PATH, PDF_LIMIT, PDF_VERSIONS, validatePdf, type PdfVersion } from '../pdf';

export async function publishPdf(version: PdfVersion, file: File): Promise<void> {
  const owner = session.requireOwner();
  if (!PDF_VERSIONS.some(v => v.id === version)) throw new Error('Unknown CV version.');
  if (file.size > PDF_LIMIT) throw new Error('Choose a PDF no larger than 5 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  validatePdf(bytes);
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 32768) binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
  if (session.requireOwner().uid !== owner.uid) throw new Error('Sign in again before publishing.');
  await set(ref(getDatabase(app), `${DOCUMENT_PATH}/${version}`), {
    name: file.name.slice(0, 200), content: btoa(binary), updatedAt: serverTimestamp(),
  });
}

export function mountEditor(root: HTMLElement, signal: AbortSignal): void {
  session.requireOwner();
  root.innerHTML = `
    <section class="editor">
      <div class="editor-heading"><div><p class="eyebrow">OWNER DASHBOARD</p><h1>Manage CV PDFs</h1><p class="signed-in"></p></div><button class="secondary" type="button" data-logout>Sign out</button></div>
      <p class="description">Manage the three public versions independently. PDF files only, up to 5 MB each. Publishing replaces that version for all visitors.</p>
      <p class="editor-status" role="status">Loading saved files…</p><p class="error" role="alert" hidden></p>
      <div class="file-grid">${PDF_VERSIONS.map(v => `
        <form data-version="${v.id}"><span class="file-label">PDF DOCUMENT</span><h2>${v.label}</h2>
          <p class="filename">Loading…</p><label for="file-${v.id}">Choose ${v.label} PDF</label>
          <input id="file-${v.id}" type="file" accept="application/pdf,.pdf" disabled>
          <button type="submit" disabled>Publish ${v.label} PDF</button>
        </form>`).join('')}</div><a class="back" href="#/">← View public CV</a>
    </section>`;
  root.querySelector<HTMLElement>('.signed-in')!.textContent = `Signed in as ${session.owner!.email}`;
  const status = root.querySelector<HTMLElement>('.editor-status')!;
  const error = root.querySelector<HTMLElement>('[role="alert"]')!;
  const logout = root.querySelector<HTMLButtonElement>('[data-logout]')!;
  const forms = [...root.querySelectorAll<HTMLFormElement>('form')];
  let busy = false;
  let loading = true;
  const updateControls = () => {
    logout.disabled = busy;
    forms.forEach(form => {
      const input = form.querySelector<HTMLInputElement>('input')!;
      input.disabled = busy || loading;
      form.querySelector<HTMLButtonElement>('button')!.disabled = busy || loading || !input.files?.length;
    });
  };
  const fail = (failure: unknown) => {
    const value = failure as { code?: string; message?: string };
    error.textContent = value.code?.toLowerCase().includes('permission')
      ? 'Firebase denied this upload. Check the owner account and deployed database rules.'
      : value.message ?? 'The request failed. Your existing PDF was kept.';
    error.hidden = false;
  };
  logout.addEventListener('click', async () => {
    try { await session.logout(); if (!signal.aborted) location.hash = '/admin/login'; } catch (failure) { fail(failure); }
  }, { signal });
  forms.forEach(form => {
    const version = form.dataset.version as PdfVersion;
    const input = form.querySelector<HTMLInputElement>('input')!;
    input.addEventListener('change', updateControls, { signal });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const file = input.files?.[0];
      if (busy || loading || !file) return;
      busy = true; error.hidden = true; status.textContent = 'Publishing…'; updateControls();
      try {
        await publishPdf(version, file);
        if (signal.aborted) return;
        form.querySelector<HTMLElement>('.filename')!.textContent = file.name;
        input.value = '';
        status.textContent = 'Published. Visitors will see the new PDF when they reload the CV.';
      } catch (failure) { status.textContent = ''; fail(failure); }
      finally { busy = false; updateControls(); }
    }, { signal });
  });
  // Read names only: opening the dashboard must not download three full PDFs.
  void Promise.all(forms.map(async form => {
    const snapshot = await get(ref(getDatabase(app), `${DOCUMENT_PATH}/${form.dataset.version}/name`));
    const name: unknown = snapshot.val();
    if (!signal.aborted) form.querySelector<HTMLElement>('.filename')!.textContent = typeof name === 'string' ? name : 'No PDF uploaded yet';
  })).then(() => { status.textContent = ''; }).catch(() => {
    status.textContent = 'Could not load saved filenames. You can still publish a replacement.';
  }).finally(() => { loading = false; updateControls(); });
}
