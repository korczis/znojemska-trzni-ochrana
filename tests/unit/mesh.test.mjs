// This repository is public, so its mesh declaration lists keys only: no address and no host
// name, comments included. A refusal names line numbers and never the text, because a CI log is
// public too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const DECLARATION = new URL('../../.ai/repo/mesh/mesh.yaml', import.meta.url);
const ADDRESS = /(?:\d{1,3}\.){3}\d{1,3}|\.ts\.net\b|\.local\b/i;

/** The numbers of the lines that hold an IPv4 address, a tailnet name or an mDNS name. */
const addressLines = (text) =>
  text.split('\n').flatMap((line, i) => (ADDRESS.test(line) ? [i + 1] : []));

test('the mesh declaration names no address and no rendezvous endpoint', () => {
  const text = readFileSync(DECLARATION, 'utf8');
  assert.deepEqual(addressLines(text), [], 'lines of .ai/repo/mesh/mesh.yaml with an address');
  assert.ok(/^ {2}endpoints: \[\]$/m.test(text), 'rendezvous.endpoints must be []');
});

test('an address is found in a value and in a comment, and keys pass', () => {
  const ip = [192, 0, 2, 7].join('.');
  const lines = [
    `    - http://${ip}:8791`,
    `    - ${'ab12'.repeat(16)}  # node ab12ab12`,
    `# reachable at box.example${'.ts'}.net`,
    `    - http://box${'.local'}:8791`,
    'version: 1.6.0',
  ];
  assert.deepEqual(addressLines(lines.join('\n')), [1, 3, 4]);
});
