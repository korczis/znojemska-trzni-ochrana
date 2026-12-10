// The one viz layer: ecInit is the only place that calls echarts.init (echarts-viz-layer).
// It refuses a hidden box, adds motion (off under prefers-reduced-motion), aria from the box's
// aria-label and a ResizeObserver; frame() makes a chart maximizable with Escape to restore.

export function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function ecInit(el) {
  if (!el || el.clientWidth === 0) return null;
  const chart = window.echarts.init(el, null, { renderer: 'canvas' });
  const setOption = chart.setOption.bind(chart);
  chart.setOption = (option, opts) =>
    setOption(
      {
        ...option,
        animation: !reducedMotion(),
        animationDuration: 850,
        animationEasing: 'cubicOut',
        animationDelay: (i) => Math.min(i * 14, 420),
        animationDurationUpdate: 380,
        aria: { enabled: true, label: { description: el.getAttribute('aria-label') } },
      },
      opts,
    );
  new ResizeObserver(() => chart.resize()).observe(el);
  return chart;
}

// Maximize the frame to the viewport; Escape or the button restores it and focus returns.
export function frame(root, { onChange }) {
  const button = root.querySelector('[data-frame-max]');
  // Every sibling along the path from the frame up to <body>: the rest of the page.
  const others = () => {
    const out = [];
    for (let n = root; n.parentElement && n !== document.body; n = n.parentElement) {
      out.push(...[...n.parentElement.children].filter((s) => s !== n));
    }
    return out;
  };
  const apply = (on) => {
    root.classList.toggle('frame-max', on);
    button.setAttribute('aria-pressed', String(on));
    button.textContent = on ? 'Obnovit' : 'Maximalizovat';
    for (const n of others()) n.inert = on;
    document.documentElement.classList.toggle('overflow-hidden', on);
  };
  const set = (on) => {
    apply(on);
    onChange(on);
    button.focus();
  };
  button.addEventListener('click', () => set(!root.classList.contains('frame-max')));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && root.classList.contains('frame-max')) set(false);
  });
  return { apply };
}
