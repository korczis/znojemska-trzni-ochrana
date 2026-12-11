// The MCP tools: the price list, a quote for an order, balancing an order to 50:50, the
// existence matrix and the page of one service. Each tool is a pure function of its arguments and the repository data.
import { balanceOrder, formatOrder, quote } from '../static/js/quote.mjs';
import { loadCenik, readToml } from '../scripts/lib.mjs';
import { servicePages } from '../scripts/pages.mjs';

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
    name: 'sluzba',
    description:
      'Stránka jedné služby nebo balíčku: cena, protějšek, balíčky, související, FAQ a JSON-LD.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'id služby, např. vanocni-bordel' } },
      required: ['id'],
    },
    run: (args, root) => {
      const pages = servicePages(loadCenik(root), readToml(root, 'zola.toml').base_url);
      const page = pages.find((p) => p.id === args.id);
      if (!page) throw new Error(`neznámá služba: ${args.id}`);
      return page;
    },
  },
];
