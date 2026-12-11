// The illustration of every service: a deterministic linocut (paper, black ink, one colour of
// its side, carved edges), composed from a small library of drawn motifs that data/services.toml
// names per service (`motifs`). The same SVG is drawn into a 1200x630 card and rasterised for
// og:image. No randomness but the carving filter's seed, which comes from the service id.
import { join } from 'node:path';

export const INK = '#111111';
export const PAPER = '#f4efe4';
export const ACCENT = { bordel: '#c8102e', klid: '#1d4ed8', both: '#c8102e' };
const KLID = ACCENT.klid;
const GLOW = '#ffd23f';

// Each motif draws into a 200x200 box with the palette { ink, paper, accent }.
export const MOTIFS = {
  kelimek: {
    label: 'kelímek svařáku',
    draw: (p) =>
      `<path fill="${p.ink}" d="M58 76h84l-13 110H71z"/>` +
      `<rect fill="${p.accent}" x="62" y="104" width="76" height="22"/>` +
      `<path fill="${p.paper}" d="M92 140h16v26H92z"/>` +
      `<path fill="none" stroke="${p.ink}" stroke-width="7" stroke-linecap="round" ` +
      `d="M80 62c-10-14 10-20 0-36M100 62c-10-14 10-20 0-36M120 62c-10-14 10-20 0-36"/>`,
  },
  bubliny: {
    label: 'dvě bubliny hádky',
    draw: (p) =>
      `<path fill="${p.ink}" d="M14 40h104a14 14 0 0 1 14 14v46a14 14 0 0 1-14 14H58l-26 22 ` +
      `4-22H14A14 14 0 0 1 0 100V54a14 14 0 0 1 14-14z"/>` +
      `<circle fill="${p.paper}" cx="40" cy="77" r="8"/><circle fill="${p.paper}" cx="66" ` +
      `cy="77" r="8"/><circle fill="${p.paper}" cx="92" cy="77" r="8"/>` +
      `<path fill="${p.accent}" d="M86 112h96a14 14 0 0 1 14 14v40a14 14 0 0 1-14 14h-14l4 20 ` +
      `-26-20H86a14 14 0 0 1-14-14v-40a14 14 0 0 1 14-14z"/>` +
      `<path fill="${p.paper}" d="M122 132h12v22h-12zM122 160h12v10h-12z"/>`,
  },
  fronta: {
    label: 'fronta postav',
    draw: (p) =>
      [0, 1, 2, 3]
        .map((i) => {
          const x = 30 + i * 46;
          const s = 1 - i * 0.12;
          const fill = i === 3 ? p.accent : p.ink;
          return (
            `<g transform="translate(${x} ${60 + i * 12}) scale(${s})">` +
            `<circle fill="${fill}" cx="0" cy="0" r="18"/>` +
            `<path fill="${fill}" d="M-24 26h48l8 96h-64z"/></g>`
          );
        })
        .join(''),
  },
  noty: {
    label: 'noty koledy',
    draw: (p) =>
      `<path fill="${p.ink}" d="M60 50l90-22v18l-90 22z"/>` +
      `<rect fill="${p.ink}" x="60" y="56" width="10" height="100"/>` +
      `<rect fill="${p.ink}" x="140" y="34" width="10" height="100"/>` +
      `<ellipse fill="${p.ink}" cx="50" cy="158" rx="22" ry="16" transform="rotate(-20 50 158)"/>` +
      `<ellipse fill="${p.accent}" cx="130" cy="136" rx="22" ry="16" ` +
      `transform="rotate(-20 130 136)"/>` +
      `<path fill="${p.accent}" d="M168 120l8 16 18 3-13 12 3 18-16-9-16 9 3-18-13-12 18-3z"/>`,
  },
  cert: {
    label: 'čert s reklamací',
    draw: (p) =>
      `<path fill="${p.accent}" d="M58 70L44 18l38 36zM142 70l14-52-38 36z"/>` +
      `<circle fill="${p.ink}" cx="100" cy="96" r="50"/>` +
      `<path fill="${p.paper}" d="M74 84l20 8-20 8zM126 84l-20 8 20 8z"/>` +
      `<path fill="none" stroke="${p.paper}" stroke-width="6" d="M78 118q22 16 44 0"/>` +
      `<path fill="${p.ink}" d="M70 140h60l10 50H60z"/>` +
      `<path fill="none" stroke="${p.ink}" stroke-width="7" stroke-linecap="round" ` +
      `d="M138 168q40 0 34 30"/><path fill="${p.accent}" d="M168 190l14 6-10 10z"/>`,
  },
  betlem: {
    label: 'hvězda a tři koruny',
    draw: (p) =>
      `<path fill="${p.accent}" d="M100 6l10 30 32 2-25 19 9 31-26-18-26 18 9-31-25-19 32-2z"/>` +
      `<path fill="none" stroke="${p.accent}" stroke-width="4" d="M100 92v20"/>` +
      [30, 100, 170]
        .map(
          (x) =>
            `<path fill="${p.ink}" d="M${x - 26} 170v-40l13 16 13-24 13 24 13-16v40z"/>` +
            `<rect fill="${p.ink}" x="${x - 26}" y="174" width="52" height="12"/>`,
        )
        .join(''),
  },
  cedule: {
    label: 'cedule Hned jsem zpátky',
    draw: (p) =>
      `<path fill="none" stroke="${p.ink}" stroke-width="5" d="M100 14L46 70M100 14l54 56"/>` +
      `<circle fill="${p.ink}" cx="100" cy="14" r="8"/>` +
      `<rect fill="${p.ink}" x="26" y="70" width="148" height="96" rx="6"/>` +
      `<path fill="${p.paper}" d="M44 92h70v10H44zM44 112h56v10H44zM44 132h66v10H44z"/>` +
      `<circle fill="${p.accent}" cx="146" cy="118" r="20"/>` +
      `<path fill="none" stroke="${p.paper}" stroke-width="5" d="M146 104v14h10"/>`,
  },
  miska: {
    label: 'dvě misky, jedna s hráškem',
    draw: (p) =>
      `<path fill="${p.ink}" d="M8 110h86a43 43 0 0 1-86 0z"/>` +
      `<path fill="${p.ink}" d="M106 110h86a43 43 0 0 1-86 0z"/>` +
      [24, 40, 56, 72, 32, 48, 64]
        .map((x, i) => `<circle fill="${p.accent}" cx="${x}" cy="${i < 4 ? 100 : 88}" r="8"/>`)
        .join('') +
      `<path fill="${p.ink}" d="M30 168h40v8H30zM128 168h40v8h-40z"/>`,
  },
  sbor: {
    label: 'mlčící sbor',
    draw: (p) =>
      [40, 100, 160]
        .map(
          (x, i) =>
            `<circle fill="${p.ink}" cx="${x}" cy="${i === 1 ? 52 : 64}" r="20"/>` +
            `<path fill="${p.paper}" d="M${x - 8} ${i === 1 ? 58 : 70}h16v4h-16z"/>` +
            `<path fill="${p.ink}" d="M${x - 28} ${i === 1 ? 82 : 94}h56l10 96h-76z"/>` +
            `<path fill="${p.accent}" d="M${x - 14} ${i === 1 ? 82 : 94}h28l-14 18z"/>`,
        )
        .join(''),
  },
  diplom: {
    label: 'diplom Ježíšek neshledal závady',
    draw: (p) =>
      `<rect fill="${p.ink}" x="16" y="30" width="168" height="124"/>` +
      `<rect fill="${p.paper}" x="26" y="40" width="148" height="104"/>` +
      `<path fill="${p.ink}" d="M48 60h104v10H48zM56 82h88v6H56zM56 96h70v6H56zM56 110h80v6H56z"/>` +
      `<path fill="${p.accent}" d="M136 138l-10 46 14-10 14 10-6-46z"/>` +
      `<circle fill="${p.accent}" cx="140" cy="134" r="20"/>` +
      `<circle fill="none" stroke="${p.paper}" stroke-width="3" cx="140" cy="134" r="12"/>`,
  },
  hvezda: {
    label: 'betlémská hvězda',
    draw: (p) =>
      `<path fill="${p.accent}" stroke="${p.ink}" stroke-width="6" d="M100 10l18 58 60-4-48 36 ` +
      `22 58-52-34-52 34 22-58-48-36 60 4z"/>` +
      `<path fill="${p.ink}" d="M30 30l3 8 8 3-8 3-3 8-3-8-8-3 8-3zM172 150l3 7 7 3-7 3-3 7-3-7-7-3 ` +
      `7-3zM24 160l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>`,
  },
  stanek: {
    label: 'stánek na trhu',
    draw: (p) =>
      `<path fill="${p.ink}" d="M10 70L100 22l90 48z"/>` +
      `<path fill="${p.accent}" d="M20 70h32l-16 24zm40 0h32l-16 24zm40 0h32l-16 24zm40 0h32l-16 24z"/>` +
      `<rect fill="${p.ink}" x="26" y="100" width="148" height="78"/>` +
      `<path fill="${p.paper}" d="M40 116h120v10H40zM40 136h80v8H40z"/>`,
  },
  retez: {
    label: 'vánoční řetěz světel',
    draw: (p) =>
      `<path fill="none" stroke="${p.ink}" stroke-width="4" d="M6 60Q100 130 194 60"/>` +
      [0, 1, 2, 3, 4, 5, 6]
        .map((i) => {
          const t = i / 6;
          const x = 6 + 188 * t;
          const y = 60 + 2 * 35 * t * (1 - t) * 2;
          const fill = i % 2 ? p.accent : p.paper;
          return `<circle fill="${fill}" stroke="${p.ink}" stroke-width="3" cx="${x}" cy="${y + 10}" r="9"/>`;
        })
        .join(''),
  },
  fanfara: {
    label: 'fanfára',
    draw: (p) =>
      `<path fill="${p.ink}" d="M24 92h70l60-40v96l-60-40H24z"/>` +
      `<rect fill="${p.ink}" x="10" y="88" width="20" height="24" rx="4"/>` +
      `<path fill="${p.accent}" d="M44 118h22l-6 30H50z"/>` +
      `<path fill="${p.paper}" d="M60 96h10v8H60zM76 96h10v8H76z"/>` +
      `<path fill="none" stroke="${p.ink}" stroke-width="6" stroke-linecap="round" ` +
      `d="M166 64l22-18M170 100h26M166 136l22 18"/>`,
  },
  zare: {
    label: 'řetěz světel v plné záři',
    draw: (p) =>
      `<path fill="none" stroke="${p.ink}" stroke-width="4" d="M24 62Q100 132 176 62"/>` +
      [0, 1, 2, 3, 4, 5, 6]
        .map((i) => {
          const t = i / 6;
          const x = 24 + 152 * t;
          const y = 50 + 140 * t * (1 - t) + 12;
          const fill = i % 3 === 1 ? p.accent : GLOW;
          return (
            `<circle fill="${GLOW}" opacity="0.35" cx="${x}" cy="${y}" r="20"/>` +
            `<circle fill="${fill}" stroke="${p.ink}" stroke-width="3" cx="${x}" cy="${y}" r="10"/>`
          );
        })
        .join('') +
      `<path fill="none" stroke="${GLOW}" stroke-width="4" stroke-linecap="round" ` +
      `d="M100 150v22M72 146l-8 18M128 146l8 18"/>`,
  },
  mesic: {
    label: 'měsíc nad trhem',
    draw: (p) =>
      `<path fill="${p.ink}" d="M120 30a60 60 0 1 0 52 92a48 48 0 1 1-52-92z"/>` +
      `<path fill="${p.accent}" d="M40 40l3 8 8 3-8 3-3 8-3-8-8-3 8-3z"/>`,
  },
  vesta: {
    label: 'vesta: jedna strana červená, druhá modrá',
    draw: (p) =>
      `<path fill="${p.accent}" d="M100 34L70 20 40 40 30 180h70z"/>` +
      `<path fill="${KLID}" d="M100 34l30-14 30 20 10 140h-70z"/>` +
      `<path fill="${p.paper}" d="M76 30l24 60 24-60-24 12z"/>` +
      `<path fill="none" stroke="${p.ink}" stroke-width="6" d="M100 90v90M70 20L40 40 30 180h140` +
      `L160 40 130 20"/><path fill="${p.paper}" d="M44 120h40v8H44zM116 120h40v8h-40z"/>`,
  },
};

// The carving filter's seed: a small stable number from the id (FNV-1a).
export function seed(id) {
  let h = 0x811c9dc5;
  for (const ch of id) h = Math.imul(h ^ ch.codePointAt(0), 0x01000193) >>> 0;
  return (h % 997) + 1;
}

export const escapeXml = (text) =>
  String(text).replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );

// Where 1, 2 or 3 motifs stand in the 400x300 scene.
const SLOTS = {
  1: [[100, 44, 1]],
  2: [
    [14, 70, 0.88],
    [210, 70, 0.88],
  ],
  3: [
    [24, 100, 0.6],
    [140, 40, 0.6],
    [256, 100, 0.6],
  ],
};

export function motifLabels(motifs) {
  return motifs.map((m) => MOTIFS[m].label);
}

// The palette of a service: a night service is carved light on dark.
export function palette(item) {
  const accent = ACCENT[item.side ?? 'both'];
  return item.kind === 'noc'
    ? { ink: PAPER, paper: INK, accent, ground: INK }
    : { ink: INK, paper: PAPER, accent, ground: PAPER };
}

// The scene of one service (or bundle) as a standalone 400x300 SVG.
export function illustration(item, alt) {
  const unknown = item.motifs.filter((m) => !MOTIFS[m]);
  if (unknown.length) throw new Error(`${item.id}: unknown motif ${unknown.join(', ')}`);
  const p = palette(item);
  const slots = SLOTS[Math.min(item.motifs.length, 3)];
  const motifs = item.motifs
    .slice(0, 3)
    .map((m, i) => {
      const [x, y, s] = slots[i];
      return `<g transform="translate(${x} ${y}) scale(${s})">${MOTIFS[m].draw(p)}</g>`;
    })
    .join('');
  const stars =
    item.kind === 'advent'
      ? `<path fill="${p.ink}" d="M30 30l3 7 7 3-7 3-3 7-3-7-7-3 7-3zM370 30l3 7 7 3-7 3-3 7-3-7-7-3 ` +
        `7-3zM30 230l3 7 7 3-7 3-3 7-3-7-7-3 7-3zM370 230l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/>`
      : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300" ` +
    `role="img" aria-label="${escapeXml(alt)}"><title>${escapeXml(alt)}</title>` +
    `<defs><filter id="rytina-${item.id}" x="-5%" y="-5%" width="110%" height="110%">` +
    `<feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="${seed(item.id)}" ` +
    `result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="3.5"/></filter></defs>` +
    `<rect fill="${p.ground}" width="400" height="300"/>` +
    `<g filter="url(#rytina-${item.id})">` +
    `<rect fill="none" stroke="${p.ink}" stroke-width="8" x="10" y="10" width="380" height="280"/>` +
    `${stars}${motifs}<rect fill="${p.ink}" x="40" y="262" width="320" height="8"/></g></svg>`
  );
}

// Words into lines of at most `max` characters (a word longer than that stands alone).
export function wrap(text, max) {
  const lines = [];
  // Czech typography: a one-letter word (s, v, k, a ...) never ends a line.
  const words = text.replace(/(^| )(\S) /g, '$1$2\u00a0').split(' ');
  for (const word of words) {
    const last = lines.at(-1);
    if (last !== undefined && `${last} ${word}`.length <= max)
      lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

// The 1200x630 social card: the scene on the left, the name, side and price on the right.
export function card(item, { alt, eyebrow, price, brand, disclaimer }) {
  const scene = illustration(item, alt)
    .replace('<svg ', '<svg x="40" y="90" ')
    .replace('width="400" height="300"', 'width="600" height="450"');
  const accent = ACCENT[item.side ?? 'both'];
  const font = 'font-family="DejaVu Sans"';
  const name = wrap(item.name, 14)
    .map((line, i) => `<tspan x="680" dy="${i ? 70 : 0}">${escapeXml(line)}</tspan>`)
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">` +
    `<rect fill="${PAPER}" width="1200" height="630"/>${scene}` +
    `<text ${font} x="680" y="150" font-size="30" font-weight="bold" fill="${accent}" ` +
    `letter-spacing="4">${escapeXml(eyebrow.toUpperCase())}</text>` +
    `<text ${font} x="680" y="230" font-size="62" font-weight="bold" fill="${INK}">${name}</text>` +
    `<rect fill="${INK}" x="680" y="420" width="460" height="70"/>` +
    `<text ${font} x="700" y="468" font-size="38" font-weight="bold" fill="${PAPER}">` +
    `${escapeXml(price)}</text>` +
    `<text ${font} x="680" y="548" font-size="26" font-weight="bold" fill="${INK}">` +
    `${escapeXml(brand)}</text>` +
    `<text ${font} x="680" y="584" font-size="20" fill="${INK}">${escapeXml(disclaimer)}</text></svg>`
  );
}

// The vendored fonts (fonts/README.md): no system font is read, so every machine renders alike.
export const FONT_FILES = ['DejaVuSans.ttf', 'DejaVuSans-Bold.ttf'].map((f) =>
  join(import.meta.dirname, '../fonts', f),
);

// An SVG rasterised (resvg, the vendored fonts): width, height, RGBA pixels and asPng().
// Imported lazily: only the build needs it.
export async function raster(svg) {
  const { Resvg } = await import('@resvg/resvg-js');
  const font = { loadSystemFonts: false, fontFiles: FONT_FILES, defaultFontFamily: 'DejaVu Sans' };
  return new Resvg(svg, { font }).render();
}

export async function png(svg) {
  return (await raster(svg)).asPng();
}
