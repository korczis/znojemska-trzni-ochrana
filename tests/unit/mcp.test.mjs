// @feature api-mcp
// @feature standard-webu
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT, run } from './helpers.mjs';
import { TOOLS } from '../../mcp/tools.mjs';

// One session: every message on stdin, one answer per request on stdout.
function session(messages) {
  const input = messages.map((m) => (typeof m === 'string' ? m : JSON.stringify(m))).join('\n');
  const { code, out } = run('mcp/server.mjs', ['--root', ROOT], { input: `${input}\n` });
  assert.equal(code, 0);
  return out
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
}

test('the MCP server speaks JSON-RPC over stdio', () => {
  const call = (id, name, args) => ({
    jsonrpc: '2.0',
    id,
    method: 'tools/call',
    params: { name, arguments: args },
  });
  const answers = session([
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    '',
    { jsonrpc: '2.0', id: 2, method: 'ping' },
    { jsonrpc: '2.0', id: 3, method: 'tools/list' },
    call(4, 'cenik', {}),
    call(5, 'cenik', { side: 'klid' }),
    call(6, 'kalkulace', { order: { 'vanocni-bordel': 1, 'svaty-klid': 1 } }),
    call(7, 'dorovnat', { order: { 'rozsviceni-s-pompou': 1 } }),
    call(8, 'matice', {}),
    call(9, 'kalkulace', { order: { neznama: 1 } }),
    call(10, 'nic', {}),
    { jsonrpc: '2.0', id: 11, method: 'resources/list' },
    'not json',
    { jsonrpc: '2.0', id: 12, method: 'tools/call', params: { name: 'dorovnat' } },
    call(13, 'sluzba', { id: 'svaty-klid' }),
    call(14, 'sluzba', { id: 'neznama' }),
    call(15, 'vitrina', { sekce: 'flows' }),
    call(16, 'vitrina', {}),
    call(17, 'stranky', {}),
    call(18, 'stranky', { cesta: '/sluzby/' }),
    call(19, 'stranky', { cesta: '/neni/' }),
  ]);
  const by = Object.fromEntries(answers.map((a) => [a.id, a]));
  assert.equal(by[1].result.serverInfo.name, 'znojemska-trzni-ochrana');
  assert.deepEqual(by[2].result, {});
  assert.deepEqual(
    by[3].result.tools.map((t) => t.name),
    TOOLS.map((t) => t.name),
  );
  assert.equal(by[4].result.structuredContent.counts.bordel, 7);
  assert.equal(by[5].result.structuredContent.services.length, 7);
  assert.equal(by[6].result.structuredContent.total, 450);
  assert.equal(by[7].result.structuredContent.quote.verdict.key, 'rovnovaha');
  assert.equal(by[8].result.structuredContent.gaps, 0);
  assert.equal(by[9].result.isError, true);
  assert.match(by[9].result.content[0].text, /neznámá služba: neznama/);
  assert.equal(by[10].error.code, -32602);
  assert.equal(by[11].error.code, -32601);
  assert.equal(by[null].error.code, -32700);
  assert.equal(by[12].result.structuredContent.query, '');
  assert.equal(by[13].result.structuredContent.counterpart.id, 'vanocni-bordel');
  assert.match(by[14].result.content[0].text, /neznámá služba: neznama/);
  assert.deepEqual(Object.keys(by[15].result.structuredContent), ['flows']);
  assert.equal(by[16].result.structuredContent.pages.path, '/');
  assert.equal(by[17].result.structuredContent['/'].crumbs.length, 0);
  assert.equal(by[18].result.structuredContent.crumbs.at(-1).path, '/sluzby/');
  assert.match(by[19].result.content[0].text, /neznámá stránka: \/neni\//);
  assert.equal(answers.length, 20, 'the notification and the blank line get no answer');
});
