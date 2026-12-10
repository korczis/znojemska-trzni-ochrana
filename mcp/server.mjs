#!/usr/bin/env node
// A stdio MCP server (JSON-RPC 2.0, one message per line) over the tools of mcp/tools.mjs.
// usage: node mcp/server.mjs [--root <dir>]
//   claude mcp add znojemska-trzni-ochrana -- node /path/to/repo/mcp/server.mjs
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { argRoot } from '../scripts/lib.mjs';
import { TOOLS } from './tools.mjs';

export const PROTOCOL = '2025-06-18';

export async function handle(message, root) {
  const { id, method, params = {} } = message;
  const reply = (result) => ({ jsonrpc: '2.0', id, result });
  const fail = (code, text) => ({ jsonrpc: '2.0', id, error: { code, message: text } });
  if (id === undefined) return null; // a notification needs no answer
  if (method === 'initialize') {
    return reply({
      protocolVersion: PROTOCOL,
      capabilities: { tools: {} },
      serverInfo: { name: 'znojemska-trzni-ochrana', version: '1.0.0' },
    });
  }
  if (method === 'ping') return reply({});
  if (method === 'tools/list') {
    return reply({
      tools: TOOLS.map(({ name, description, inputSchema }) => ({
        name,
        description,
        inputSchema,
      })),
    });
  }
  if (method === 'tools/call') {
    const tool = TOOLS.find((t) => t.name === params.name);
    if (!tool) return fail(-32602, `unknown tool ${params.name}`);
    try {
      const result = await tool.run(params.arguments ?? {}, root);
      return reply({
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        structuredContent: result,
      });
    } catch (error) {
      return reply({ content: [{ type: 'text', text: error.message }], isError: true });
    }
  }
  return fail(-32601, `method not found: ${method}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = argRoot(process.argv);
  const lines = createInterface({ input: process.stdin });
  for await (const line of lines) {
    if (!line.trim()) continue;
    let answer;
    try {
      answer = await handle(JSON.parse(line), root);
    } catch {
      answer = { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } };
    }
    if (answer) process.stdout.write(`${JSON.stringify(answer)}\n`);
  }
}
