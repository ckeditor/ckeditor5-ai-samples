import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import express from 'express';
import { serveMcpTools, type McpTools } from '../backend/mcp-server.js';

const CARD = {
  uri: 'ui://app/card',
  name: 'card',
  mimeType: 'text/html;profile=mcp-app',
  text: '<p>card</p>',
  _meta: { ui: { prefersBorder: true } },
};

async function rpc(url: string, method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  const body = await response.text();
  const json = body.startsWith('{')
    ? body
    : body
        .split('\n')
        .find(line => line.startsWith('data: '))!
        .slice(6);

  return JSON.parse(json) as Record<string, unknown>;
}

test('serveMcpTools lists and reads the resources of the tools', async t => {
  const mcp: McpTools = { tools: [], resources: [CARD], call: async () => ({ content: [] }) };
  const app = express();

  app.all('/mcp', serveMcpTools('app', mcp));

  const server = app.listen(0);

  t.after(() => server.close());

  const url = `http://localhost:${(server.address() as AddressInfo).port}/mcp`;
  const listed = await rpc(url, 'resources/list');
  const read = await rpc(url, 'resources/read', { uri: CARD.uri });
  const missing = await rpc(url, 'resources/read', { uri: 'ui://app/other' });

  assert.deepEqual(listed.result, { resources: [{ uri: CARD.uri, name: 'card', mimeType: CARD.mimeType }] });
  assert.deepEqual(read.result, {
    contents: [{ uri: CARD.uri, mimeType: CARD.mimeType, text: '<p>card</p>', _meta: { ui: { prefersBorder: true } } }],
  });
  assert.ok(missing.error);
});
