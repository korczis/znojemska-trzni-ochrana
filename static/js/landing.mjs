// The landing's own interactivity: the side switcher (?strana=), the service tour (a Flowbite
// carousel that plays only without reduced motion, with a pause button, arrow keys and swipe),
// the mobile CTA bar that steps aside over the hero, the order and the footer, and the scroll spy of the
// section sub-nav. The order and the chart are app.mjs.
import { mergeQuery, stepAside } from './site.mjs';
import { reducedMotion } from './viz.mjs';

export const SIDES = ['bordel', 'klid'];

// The side the address asks for; anything else is both sides ('').
export function sideFrom(search) {
  const side = new URLSearchParams(search).get('strana');
  return SIDES.includes(side) ? side : '';
}

function applySide(side) {
  for (const el of document.querySelectorAll('[data-strana]')) {
    el.setAttribute('aria-pressed', String(el.dataset.strana === side));
  }
  for (const el of document.querySelectorAll('[data-side]')) {
    el.classList.toggle('strana-on', el.dataset.side === side);
    el.classList.toggle('strana-dim', Boolean(side) && el.dataset.side !== side);
  }
  mergeQuery({ strana: side });
}

function initSides() {
  applySide(sideFrom(window.location.search));
  document.addEventListener('click', (e) => {
    const button = e.target.closest('[data-strana]');
    if (!button) return;
    applySide(button.dataset.strana);
    if (button.hasAttribute('data-strana-scroll')) {
      const behavior = reducedMotion() ? 'auto' : 'smooth';
      document.getElementById('cenik').scrollIntoView({ behavior });
    }
  });
}

// Flowbite builds the carousel on window load; it is rendered static and played from here.
function initTour() {
  const root = document.getElementById('prehlidka');
  const tour = window.FlowbiteInstances.getInstance('Carousel', 'prehlidka');
  const toggle = root.querySelector('[data-carousel-toggle]');
  // Only the slide in view takes focus: the neighbours sit off-screen in the overflow box, and a
  // Tab into one would scroll the box sideways.
  const items = [...root.querySelectorAll('[data-carousel-item]')];
  const settle = () => {
    for (const el of items) el.inert = el !== tour.getActiveItem().el;
  };
  tour.updateOnChange(settle);
  settle();
  const play = (on) => {
    if (on) tour.cycle();
    else {
      // Flowbite 4.0.2's pause() clears the timer but keeps its id, and slideTo() restarts any
      // timer it sees: forget it, so a paused tour stays paused after next, prev or a dot.
      tour.pause();
      tour._intervalInstance = null;
    }
    root.dataset.playing = String(on);
    toggle.setAttribute('aria-pressed', String(!on));
    toggle.textContent = on ? 'Pozastavit' : 'Přehrát';
  };
  play(!reducedMotion());
  toggle.addEventListener('click', () => play(root.dataset.playing !== 'true'));
  root.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') tour.next();
    if (e.key === 'ArrowLeft') tour.prev();
  });
  let startX = 0;
  root.addEventListener('touchstart', (e) => (startX = e.changedTouches[0].clientX), {
    passive: true,
  });
  root.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - startX;
    if (Math.abs(dx) > 40) return dx < 0 ? tour.next() : tour.prev();
  });
  root.dataset.ready = 'true';
}

function initCtaBar() {
  stepAside(document.getElementById('cta-bar'), [
    document.getElementById('hero'),
    document.getElementById('objednavka'),
    document.querySelector('[data-footer]'),
  ]);
}

// The sub-nav marks the section crossing the upper third of the viewport.
function initSpy() {
  const links = [...document.querySelectorAll('[data-spy] a[href^="#"]')];
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries.filter((e) => e.isIntersecting)) {
        for (const a of links)
          a.setAttribute('aria-current', String(a.hash === `#${entry.target.id}`));
      }
    },
    { rootMargin: '-30% 0px -65% 0px' },
  );
  for (const a of links) observer.observe(document.querySelector(a.hash));
}

initSides();
initCtaBar();
initSpy();
window.addEventListener('load', initTour);
