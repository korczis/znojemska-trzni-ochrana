// The showcase (/vitrina/). The site map as an ECharts tree: a click on a branch re-roots the
// tree there (the address keeps it as ?uzel=, back and forward restore it), a click on a leaf or
// on the current root opens its page. The frame maximizes (?max=1, Escape restores). The sub-nav
// marks the section in view, the dark-mode demo drives the real theme toggle, and the standard
// section inspects any page of the route layer (Alpine, ?stranka=).
import { ecInit, frame } from './viz.mjs';
import { isDark, mergeQuery } from './site.mjs';

const tree = JSON.parse(document.getElementById('vitrina-data').textContent);
const nodes = new Map();
const parents = new Map();
const walk = (node, parent) => {
  nodes.set(node.path, node);
  parents.set(node.path, parent);
  for (const child of node.children) walk(child, node);
};
walk(tree, null);

// Slots of the validated palette (echarts-viz-layer); ink and lines from the Pro grays.
const COLORS = {
  light: {
    home: '#111827',
    section: '#6250d6',
    page: '#2a78d6',
    anchor: '#e34948',
    api: '#1baf7a',
    ink: '#111827',
    line: '#d1d5db',
  },
  dark: {
    home: '#f9fafb',
    section: '#9085e9',
    page: '#3987e5',
    anchor: '#e66767',
    api: '#199e70',
    ink: '#f9fafb',
    line: '#4b5563',
  },
};
const KINDS = { home: 'Úvod', section: 'Sekce', page: 'Stránka', anchor: 'Kotva', api: 'API' };

const $ = (selector) => document.querySelector(selector);
const esc = (text) => String(text).replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`);
const rootOf = (search) => {
  const node = nodes.get(new URLSearchParams(search).get('uzel'));
  return node && node.children.length ? node.path : '/';
};
const state = { root: rootOf(window.location.search), chart: null };

const toData = (node, c) => ({
  name: node.name,
  path: node.path,
  itemStyle: { color: c[node.kind], borderColor: c[node.kind] },
  children: node.children.map((child) => toData(child, c)),
});

function option() {
  const c = COLORS[isDark() ? 'dark' : 'light'];
  const narrow = $('#ia-chart').clientWidth < 640;
  return {
    tooltip: {
      trigger: 'item',
      formatter: (p) => `<b>${esc(p.data.name)}</b><br>${esc(p.data.path)}`,
    },
    series: [
      {
        type: 'tree',
        data: [toData(nodes.get(state.root), c)],
        orient: 'LR',
        top: 16,
        bottom: 16,
        left: narrow ? '30%' : '16%',
        right: narrow ? '34%' : '24%',
        symbol: 'circle',
        symbolSize: 12,
        initialTreeDepth: -1,
        expandAndCollapse: false,
        roam: false,
        label: {
          position: 'left',
          verticalAlign: 'middle',
          align: 'right',
          color: c.ink,
          fontSize: 12,
          width: narrow ? 90 : 160,
          overflow: 'truncate',
          ellipsis: '…',
        },
        leaves: { label: { position: 'right', align: 'left' } },
        lineStyle: { color: c.line, width: 1.5, curveness: 0.5 },
        emphasis: { focus: 'descendant' },
      },
    ],
  };
}

function renderDetail() {
  const node = nodes.get(state.root);
  $('[data-ia-kind]').textContent = KINDS[node.kind];
  $('[data-ia-name]').textContent = node.name;
  $('[data-ia-description]').textContent = node.description;
  $('[data-ia-open]').href = node.url;
  $('[data-ia-children]').innerHTML = node.children
    .map(
      (child) =>
        `<li><a href="${esc(child.url)}" class="hover:underline" data-child="${esc(child.path)}">` +
        `${esc(child.name)}</a></li>`,
    )
    .join('');
  const trail = [];
  for (let n = node; n; n = parents.get(n.path)) trail.unshift(n);
  $('[data-ia-crumbs]').innerHTML = trail
    .map((n, i) =>
      i === trail.length - 1
        ? `<li><span aria-current="page" class="text-body">${esc(n.name)}</span></li>`
        : `<li><button type="button" data-crumb="${esc(n.path)}" class="text-body hover:text-fg-brand">${esc(n.name)}</button><span class="mx-1 text-gray-400" aria-hidden="true">/</span></li>`,
    )
    .join('');
}

function render() {
  renderDetail();
  state.chart?.setOption(option(), { notMerge: true });
}

// A new root is a step the reader can go back from: pushed, merged into the address.
function reroot(path) {
  state.root = path;
  const params = new URLSearchParams(window.location.search);
  if (path === '/') params.delete('uzel');
  else params.set('uzel', path);
  const query = params.toString();
  const url = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
  window.history.pushState(null, '', url);
  render();
}

$('[data-ia-crumbs]').addEventListener('click', (e) => {
  const crumb = e.target.closest('[data-crumb]');
  if (crumb) reroot(crumb.dataset.crumb);
});
// Back and forward restore the whole address: the root (?uzel=) and the maximized frame (?max=).
window.addEventListener('popstate', () => {
  state.root = rootOf(window.location.search);
  iaFrame.apply(new URLSearchParams(window.location.search).get('max') === '1');
  render();
});
document.addEventListener('theme-change', render);

const iaFrame = frame($('#ia-frame'), {
  onChange: (on) => mergeQuery({ max: on ? '1' : '' }),
});
if (new URLSearchParams(window.location.search).get('max') === '1') iaFrame.apply(true);

// The section in view, marked in the sticky sub-nav.
const links = [...document.querySelectorAll('[data-spy]')];
const spy = new IntersectionObserver(
  (entries) => {
    for (const entry of entries.filter((e) => e.isIntersecting)) {
      for (const a of links)
        a.setAttribute('aria-current', String(a.hash === `#${entry.target.id}`));
    }
  },
  { rootMargin: '-30% 0px -60% 0px' },
);
for (const a of links) spy.observe(document.getElementById(a.hash.slice(1)));

$('[data-demo-theme]')?.addEventListener('click', () => $('#theme-toggle').click());

renderDetail();
// Init when the box has its width (setTimeout, never rAF: echarts-viz-layer), then settle.
setTimeout(() => {
  state.chart = ecInit($('#ia-chart'));
  state.chart.on('click', (p) => {
    const node = nodes.get(p.data.path);
    if (node.children.length && node.path !== state.root) reroot(node.path);
    else window.location.assign(node.url);
  });
  render();
  document.documentElement.dataset.ia = 'ready';
}, 30);
setTimeout(() => state.chart?.resize(), 300);

// The standard section: an Alpine component over the route layer (static/api/v1/routes.json,
// embedded as #routes-data). The page picked is kept in the address as ?stranka=.
export function routeInspector(routes, search, root) {
  const picked = new URLSearchParams(search).get('stranka');
  return {
    path: routes[picked] ? picked : '/',
    get route() {
      return routes[this.path];
    },
    count: (text) => [...text].length,
    link: (path) => `${root}${path}`,
    remember() {
      mergeQuery({ stranka: this.path === '/' ? '' : this.path });
    },
  };
}

document.addEventListener('alpine:init', () => {
  const routes = JSON.parse($('#routes-data').textContent);
  const root = $('[data-route-inspector]').dataset.siteRoot;
  window.Alpine.data('routeInspector', () => routeInspector(routes, window.location.search, root));
});
