import './style.css';
import { mountCv } from './cv';

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <div class="shell">
    <a class="skip-link" href="#resume">Skip to CV</a>
    <header class="site-header">
      <a class="brand" href="#/" aria-label="Mor Bargig CV"><span class="monogram">MB<span>.</span></span><span>Mor Bargig<small>Curriculum vitae</small></span></a>
      <a class="admin-sign-in" href="#/admin/login">Admin sign in</a>
      <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="navigation">Menu</button>
      <nav id="navigation" aria-label="Main navigation">
        <a href="https://github.com/morbargig" target="_blank" rel="noopener noreferrer">GitHub ↗</a>
        <a href="https://www.linkedin.com/in/mor-bargig-744854182/" target="_blank" rel="noopener noreferrer">LinkedIn ↗</a>
        <a class="contact-link" href="mailto:mobargig@gmail.com">Contact me ↗</a>
      </nav>
    </header>
    <main id="content"></main>
    <footer><span>© ${new Date().getFullYear()} Mor Bargig</span><div><a href="mailto:mobargig@gmail.com">Email ↗</a><a href="tel:+972528612379">Call ↗</a><a href="https://morbargig.github.io/" target="_blank" rel="noopener noreferrer">Portfolio ↗</a></div></footer>
  </div>`;
const root = app.querySelector<HTMLElement>('main')!;
const menu = app.querySelector<HTMLButtonElement>('.menu-toggle')!;
const nav = app.querySelector<HTMLElement>('nav')!;
const closeMenu = () => { menu.setAttribute('aria-expanded', 'false'); menu.textContent = 'Menu'; nav.classList.remove('open'); };
menu.addEventListener('click', () => {
  const open = menu.getAttribute('aria-expanded') !== 'true';
  menu.setAttribute('aria-expanded', String(open));
  menu.textContent = open ? 'Close menu' : 'Menu';
  nav.classList.toggle('open', open);
});
app.querySelector('.skip-link')!.addEventListener('click', event => {
  event.preventDefault();
  if (location.hash.startsWith('#/admin')) { location.hash = '/'; return; }
  document.querySelector<HTMLElement>('#resume')?.focus();
  document.querySelector('#resume')?.scrollIntoView({ block: 'start' });
});
let route: AbortController | undefined;
async function renderRoute() {
  closeMenu();
  route?.abort();
  route = new AbortController();
  const signal = route.signal;
  root.replaceChildren();
  if (!location.hash.startsWith('#/admin')) { mountCv(root, signal); return; }
  root.innerHTML = '<p role="status" class="viewer-status">Loading owner access…</p>';
  try {
    const { mountAdmin } = await import('./admin/admin');
    if (!signal.aborted) await mountAdmin(root, signal);
  } catch {
    if (!signal.aborted) root.innerHTML = '<p role="alert" class="error">Owner access could not be loaded. Check your connection and reload.</p>';
  }
}
window.addEventListener('hashchange', () => void renderRoute());
void renderRoute();
