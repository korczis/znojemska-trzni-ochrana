// Every page: the three-state-free Flowbite theme toggle (light/dark, remembered), and on the
// leaflet page the chain of lights and the print button. State that matters lives in the URL.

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

function initTheme() {
  const button = document.getElementById('theme-toggle');
  const sync = () => {
    document.getElementById('theme-toggle-dark-icon').classList.toggle('hidden', isDark());
    document.getElementById('theme-toggle-light-icon').classList.toggle('hidden', !isDark());
    button.setAttribute('aria-pressed', String(isDark()));
  };
  sync();
  button.addEventListener('click', () => {
    document.documentElement.classList.toggle('dark');
    window.localStorage.setItem('color-theme', isDark() ? 'dark' : 'light');
    sync();
    document.dispatchEvent(new CustomEvent('theme-change'));
  });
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

initTheme();
initChain();
