// The site's two algorithms as steps, for /technologie/algoglyph/: the 50:50 balance (the very
// balanceOrder of quote.mjs, heard step by step) and the price-list order (insertion sort with the
// very comparator sortServices uses). The page draws them, the MCP tool returns them.
import { balanceOrder, compareServices, quote } from './quote.mjs';

// Step 0 is the order as given; each further step adds the one service balanceOrder picked.
export function balanceSteps(cenik, order) {
  const steps = [
    { step: 0, light: null, gap: null, fits: null, pick: null, order, quote: quote(cenik, order) },
  ];
  const final = balanceOrder(cenik, order, (s) => steps.push(s));
  return { steps, final };
}

// Insertion sort of the services in their written order: each step slides one service left past
// every service compareServices puts after it. The last step is the order sortServices gives.
export function insertionSteps(services) {
  const list = [...services];
  const steps = [
    { step: 0, id: null, from: null, to: null, compared: 0, ids: list.map((s) => s.id) },
  ];
  for (let i = 1; i < list.length; i += 1) {
    const key = list[i];
    let j = i - 1;
    let compared = 1;
    while (j >= 0 && compareServices(list[j], key) > 0) {
      list[j + 1] = list[j];
      j -= 1;
      compared += j >= 0 ? 1 : 0;
    }
    list[j + 1] = key;
    steps.push({ step: i, id: key.id, from: i, to: j + 1, compared, ids: list.map((s) => s.id) });
  }
  return steps;
}
