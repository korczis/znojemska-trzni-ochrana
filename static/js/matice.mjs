// The existence matrix on /projekt/: filter the features by name, by the state of their cells
// (gaps, not applicable) and focus one column. The state lives in the URL (?q=&stav=&sloupec=):
// read on load, written on every change (a pushed entry for a choice, a replaced one while
// typing) and read again on back and forward.

const STAV = ['vse', 'mezery', 'na'];
const WANTED = { mezery: 'gap', na: 'na' };

// Case- and diacritics-free text, so "matice" finds "Matice" and "pretahovana" "Přetahovaná".
export const fold = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function readState(search, columns) {
  const params = new URLSearchParams(search);
  const stav = params.get('stav');
  const sloupec = params.get('sloupec');
  return {
    q: params.get('q') ?? '',
    stav: STAV.includes(stav) ? stav : 'vse',
    sloupec: columns.includes(sloupec) ? sloupec : '',
  };
}

export function queryOf({ q, stav, sloupec }) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (stav !== 'vse') params.set('stav', stav);
  if (sloupec) params.set('sloupec', sloupec);
  return params.toString();
}

function initMatrix(root) {
  const input = root.querySelector('[data-filter-q]');
  const buttons = [...root.querySelectorAll('[data-filter-stav]')];
  const select = root.querySelector('[data-filter-sloupec]');
  const columns = [...select.options].map((o) => o.value).filter(Boolean);
  const rows = [...root.querySelectorAll('tr[data-feature]')];
  const empty = root.querySelector('[data-matrix-empty]');
  const shown = root.querySelector('[data-matrix-shown]');
  let state = readState(window.location.search, columns);

  const apply = () => {
    input.value = state.q;
    for (const b of buttons) {
      b.setAttribute('aria-pressed', String(b.dataset.filterStav === state.stav));
    }
    select.value = state.sloupec;
    for (const el of root.querySelectorAll('[data-column]')) {
      el.hidden = Boolean(state.sloupec) && el.dataset.column !== state.sloupec;
    }
    const q = fold(state.q.trim());
    let count = 0;
    for (const row of rows) {
      const cells = [...row.querySelectorAll('td[data-column]')].filter((c) => !c.hidden);
      const named = fold(row.dataset.name).includes(q);
      const stated =
        state.stav === 'vse' || cells.some((c) => c.dataset.state === WANTED[state.stav]);
      row.hidden = !(named && stated);
      count += row.hidden ? 0 : 1;
    }
    empty.hidden = count > 0;
    shown.textContent = String(count);
  };

  const commit = (changes, push) => {
    state = { ...state, ...changes };
    apply();
    const query = queryOf(state);
    const url = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
    // A control that changes nothing (the active button clicked again) adds no history entry.
    const here = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    window.history[push && url !== here ? 'pushState' : 'replaceState'](null, '', url);
  };

  input.addEventListener('input', () => commit({ q: input.value }, false));
  for (const b of buttons) {
    b.addEventListener('click', () => commit({ stav: b.dataset.filterStav }, true));
  }
  select.addEventListener('change', () => commit({ sloupec: select.value }, true));
  window.addEventListener('popstate', () => {
    state = readState(window.location.search, columns);
    apply();
  });
  apply();
}

initMatrix(document.querySelector('[data-matrix]'));
