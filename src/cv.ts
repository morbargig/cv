import { ENGLISH_FALLBACK, firebaseConfig } from './config';
import { decodePdfDocument, DOCUMENT_PATH, PDF_VERSIONS, type PdfVersion } from './pdf';
import { fitViewport } from './viewport';

export function mountCv(root: HTMLElement, signal: AbortSignal): void {
  root.innerHTML = `
    <section class="cv-intro" aria-labelledby="page-title">
      <img class="avatar" src="${import.meta.env.BASE_URL}profile.jpeg" alt="Mor Bargig" width="88" height="88">
      <div><p class="eyebrow">EXPERIENCE · SKILLS · EDUCATION</p><h1 id="page-title">Mor Bargig<span> / CV</span></h1><p class="role">Full-Stack & DevOps Engineer</p></div>
    </section>
    <div class="version-tabs" role="group" aria-label="CV version">
      ${PDF_VERSIONS.map(v => `<button type="button" data-version="${v.id}" aria-pressed="false">${v.label}</button>`).join('')}
    </div>
    <p class="viewer-status" role="status" hidden></p>
    <section class="resume" id="resume" aria-labelledby="resume-title" tabindex="-1">
      <div class="document-toolbar"><h2 id="resume-title">English CV</h2><a class="open-pdf" target="_blank" rel="noopener noreferrer">Open PDF ↗</a></div>
      <div class="document-view"></div>
      <div class="empty-version" hidden><p>This version has not been uploaded yet.</p></div>
    </section>`;
  const preview = root.querySelector<HTMLElement>('.document-view')!;
  const empty = root.querySelector<HTMLElement>('.empty-version')!;
  const link = root.querySelector<HTMLAnchorElement>('.open-pdf')!;
  const status = root.querySelector<HTMLElement>('.viewer-status')!;
  const title = root.querySelector<HTMLElement>('#resume-title')!;
  const cache = new Map<PdfVersion, Uint8Array | null>();
  let request: AbortController | undefined;
  let objectUrl = '';
  let previewController: AbortController | undefined;
  let selected: PdfVersion = 'english';
  const mobile = window.matchMedia?.('(max-width: 700px), (hover: none) and (pointer: coarse)');

  const show = (version: PdfVersion, bytes?: Uint8Array | null) => {
    previewController?.abort();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = bytes ? URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' })) : '';
    const href = objectUrl || (version === 'english' ? ENGLISH_FALLBACK : '');
    link.hidden = !href;
    link.removeAttribute('href');
    if (href) link.href = href;
    preview.hidden = !href;
    empty.hidden = !!href;
    preview.replaceChildren();
    preview.classList.toggle('mobile-pdf', !!mobile?.matches);
    if (href && mobile?.matches) {
      const rendering = previewController = new AbortController();
      const fail = () => {
        if (rendering.signal.aborted || signal.aborted) return;
        status.textContent = 'The preview could not be displayed. Use Open PDF above.';
        status.hidden = false;
      };
      void import('./mobile-pdf').then(({ renderMobilePdf }) => {
        if (!rendering.signal.aborted) return renderMobilePdf(preview, href, rendering.signal, fail);
      }).catch(fail);
    } else if (href) {
      const iframe = document.createElement('iframe');
      iframe.title = `${PDF_VERSIONS.find(v => v.id === version)!.label} CV`;
      iframe.src = `${href}#view=FitH&zoom=page-width`;
      preview.append(iframe);
    }
  };
  const select = async (version: PdfVersion) => {
    selected = version;
    request?.abort();
    request = undefined;
    title.textContent = `${PDF_VERSIONS.find(v => v.id === version)!.label} CV`;
    root.querySelectorAll<HTMLButtonElement>('[data-version]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.version === version));
    });
    status.hidden = true;
    show(version, cache.get(version));
    if (cache.has(version)) return;
    const controller = request = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    status.textContent = 'Loading CV…';
    status.hidden = false;
    try {
      const response = await fetch(`${firebaseConfig.databaseURL}/${DOCUMENT_PATH}/${version}.json`, { signal: controller.signal, cache: 'no-store' });
      if (!response.ok) throw new Error('CV request failed');
      const value: unknown = await response.json();
      if (signal.aborted || request !== controller) return;
      const bytes = value === null ? null : decodePdfDocument(value);
      cache.set(version, bytes);
      show(version, bytes);
      status.hidden = true;
    } catch {
      if (signal.aborted || request !== controller) return;
      status.textContent = version === 'english'
        ? 'The saved CV could not be loaded. Showing the portfolio copy.'
        : 'This CV could not be loaded. Select the version again to retry.';
      status.hidden = false;
    } finally { clearTimeout(timeout); }
  };
  root.querySelectorAll<HTMLButtonElement>('[data-version]').forEach(button => {
    button.addEventListener('click', () => void select(button.dataset.version as PdfVersion), { signal });
  });
  mobile?.addEventListener('change', () => show(selected, cache.get(selected)), { signal });
  signal.addEventListener('abort', () => { request?.abort(); previewController?.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); }, { once: true });
  fitViewport(preview, signal);
  void select('english');
}
