// The MCP tools: the price list, a quote for an order, balancing an order to 50:50, the
// existence matrix and the /technologie/ section (Majordomus, Algoglyph, Prismatic). Each tool is a pure function of its arguments and the repository data.
import { balanceOrder, formatOrder, quote } from '../static/js/quote.mjs';
import { loadCenik } from '../scripts/lib.mjs';

const orderSchema = {
  type: 'object',
  description: 'Objednávka: id služby -> počet jednotek, např. {"vanocni-bordel": 2}',
  additionalProperties: { type: 'integer', minimum: 1 },
};

function validOrder(cenik, order) {
  const ids = new Set(cenik.services.map((s) => s.id));
  const unknown = Object.keys(order ?? {}).filter((id) => !ids.has(id));
  if (unknown.length) throw new Error(`neznámá služba: ${unknown.join(', ')}`);
  return order ?? {};
}

export const TOOLS = [
  {
    name: 'cenik',
    description: 'Ceník Znojemské tržní ochrany (fiktivní): bordel a klid, balíčky, počty.',
    inputSchema: {
      type: 'object',
      properties: { side: { enum: ['bordel', 'klid'], description: 'Jen jedna strana' } },
    },
    run: (args, root) => {
      const cenik = loadCenik(root);
      return args.side ? { side: args.side, services: cenik.sides[args.side] } : cenik;
    },
  },
  {
    name: 'kalkulace',
    description: 'Spočítá objednávku: řádky, slevy balíčků, celkem a poměr bordel/klid.',
    inputSchema: { type: 'object', properties: { order: orderSchema }, required: ['order'] },
    run: (args, root) => {
      const cenik = loadCenik(root);
      return quote(cenik, validOrder(cenik, args.order));
    },
  },
  {
    name: 'dorovnat',
    description: 'Doplní objednávku službami slabší strany, až je trh v rovnováze 50:50.',
    inputSchema: { type: 'object', properties: { order: orderSchema }, required: ['order'] },
    run: (args, root) => {
      const cenik = loadCenik(root);
      const order = balanceOrder(cenik, validOrder(cenik, args.order));
      return { order, query: formatOrder(order), quote: quote(cenik, order) };
    },
  },
  {
    name: 'matice',
    description: 'Matice existence: každá funkce proti testům, dokumentaci, UI, API a MCP.',
    inputSchema: { type: 'object', properties: {} },
    run: async (_args, root) => {
      const { computeMatrix } = await import('../scripts/matrix.mjs');
      return computeMatrix(root);
    },
  },
  {
    name: 'technologie',
    description:
      'Majordomus, Algoglyph a Prismatic: jejich role ve webu. Pravidla .ai/ (hledání dotazem), ' +
      'brány, hooky, desky Algoglyphu a algoritmy webu krok za krokem nad objednávkou.',
    inputSchema: {
      type: 'object',
      properties: {
        tema: { enum: ['majordomus', 'algoglyph', 'prismatic'], description: 'Jen jeden projekt' },
        dotaz: { type: 'string', description: 'Hledat v pravidlech (id, název, znění)' },
        order: orderSchema,
      },
    },
    run: async (args, root) => {
      const { buildTechnologie } = await import('../scripts/technologie.mjs');
      const { balanceSteps, insertionSteps } = await import('../static/js/algoritmy.mjs');
      const t = buildTechnologie(root);
      const q = (args.dotaz ?? '').toLowerCase();
      const rules = t.majordomus.rules.filter((r) =>
        `${r.id} ${r.title} ${r.statement}`.toLowerCase().includes(q),
      );
      const cenik = loadCenik(root);
      const order = validOrder(cenik, args.order);
      const steps = Object.keys(order).length ? balanceSteps(cenik, order).steps : [];
      const byId = new Map(cenik.services.map((s) => [s.id, s]));
      const parts = {
        majordomus: { ...t.majordomus, rules },
        algoglyph: {
          ...t.algoglyph,
          balance: steps.map((s) => ({
            step: s.step,
            pick: s.pick?.id ?? null,
            fits: s.fits,
            share: s.quote.share,
            verdict: s.quote.verdict.key,
          })),
          sort: insertionSteps(t.algoglyph.order.raw.map((id) => byId.get(id))),
        },
        prismatic: t.prismatic,
      };
      if (args.tema) return parts[args.tema];
      const pages = t.pages.map(({ path, title, description }) => ({ path, title, description }));
      return { pages, ...parts };
    },
  },
];
