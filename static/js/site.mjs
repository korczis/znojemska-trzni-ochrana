// Every page: Alpine.js (self-hosted from node_modules by prebuild) with the theme store behind
// the navbar's toggle (light/dark, remembered under Flowbite's localStorage key), and on the
// leaflet page the chain of lights and the print button. State that matters lives in the URL.
import Alpine from './vendor/alpine.esm.js';

export function mergeQuery(changes) {
  const params = new URLSearchParams(window.location.search);
  for (const [key, value] of Object.entries(changes)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  const query = params.toString();
  const url = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
  window.history.replaceState(null, '', url);
}

// A bar fixed to the bottom of a phone steps aside (slides out and goes inert, so it takes no
// focus) while any of the targets is in view: the footer it would cover, and the content it
// would only repeat.
export function stepAside(bar, targets) {
  const inView = new Set();
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) inView.add(entry.target);
      else inView.delete(entry.target);
    }
    const away = inView.size > 0;
    bar.classList.toggle('cta-bar-away', away);
    bar.inert = away;
  });
  for (const target of targets) observer.observe(target);
}

export function isDark() {
  return document.documentElement.classList.contains('dark');
}

// $store.theme: `dark` follows html.dark (set before the first paint by base.html), toggle()
// flips it, remembers the choice and tells the charts (theme-change) to redraw.
export function themeStore() {
  return {
    dark: isDark(),
    toggle() {
      this.dark = !this.dark;
      document.documentElement.classList.toggle('dark', this.dark);
      window.localStorage.setItem('color-theme', this.dark ? 'dark' : 'light');
      document.dispatchEvent(new CustomEvent('theme-change'));
    },
  };
}

// Alpine starts when the document is parsed and every module has run (modules are deferred and
// DOMContentLoaded follows them), so a page module can register its Alpine.data components on
// alpine:init first.
function initAlpine() {
  Alpine.store('theme', themeStore());
  window.Alpine = Alpine;
  document.addEventListener('DOMContentLoaded', () => Alpine.start());
}

function initChain() {
  const chain = document.getElementById('retez');
  if (!chain) return;
  const button = document.querySelector('[data-light-chain]');
  const apply = (on) => {
    chain.classList.toggle('lit', on);
    button.setAttribute('aria-pressed', String(on));
    button.textContent = on ? 'Zhasnout řetěz' : 'Rozsvítit řetěz';
  };
  apply(new URLSearchParams(window.location.search).get('svit') === '1');
  button.addEventListener('click', () => {
    const on = !chain.classList.contains('lit');
    apply(on);
    mergeQuery({ svit: on ? '1' : '' });
  });
  document.querySelector('[data-print]').addEventListener('click', () => window.print());
}

initAlpine();
initChain();
