import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import test, { type TestContext } from 'node:test';
import { createServerApp } from '../src/server.js';

const pageConfig = {
  licenseKey: 'license',
  webSocketUrl: 'wss://example.test/ws',
  bundleVersion: 'bundle-1',
  documentId: 'doc',
  formUrl: 'http://n8n.test/form/deal-update',
  users: [{ id: 'alex', name: 'Alex Kim' }],
};

/** Starts a server for the test, and returns its address. */
async function listen(t: TestContext, handler: RequestListener): Promise<string> {
  const server = createServer(handler).listen(0, '127.0.0.1');

  await once(server, 'listening');
  t.after(() => server.close());

  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

const post = (url: string, body?: unknown) => fetch(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

test('a review waits until the reviewer is done, then the workflow continues', async t => {
  // Stands in for n8n: records the calls that continue a run of the workflow.
  const resumed: unknown[] = [];
  const n8n = await listen(t, async (req, res) => {
    resumed.push({ path: req.url, body: JSON.parse(Buffer.concat(await req.toArray()).toString()) });
    res.end();
  });
  const app = await listen(t, createServerApp(pageConfig, async () => 'token', n8n));
  const request = { summary: 'Changed the fee.', suggestions: 3, resumeUrl: `${n8n}/webhook-waiting/7` };

  assert.equal((await post(`${app}/review-requests`, request)).status, 204);

  // The page sees the review, but not the address that continues the workflow.
  assert.deepEqual(await (await fetch(`${app}/review-requests`)).json(), {
    requests: [{ summary: 'Changed the fee.', suggestions: 3 }],
  });

  assert.equal((await post(`${app}/review-requests/done?user=alex`)).status, 204);
  assert.deepEqual(resumed, [{ path: '/webhook-waiting/7', body: { reviewedBy: 'Alex Kim' } }]);
  assert.deepEqual(await (await fetch(`${app}/review-requests`)).json(), { requests: [] });
});

test('the backend refuses a review whose resume address is not on n8n', async t => {
  const app = await listen(t, createServerApp(pageConfig, async () => 'token', 'http://n8n.test'));
  const request = { summary: 'Changed the fee.', suggestions: 3, resumeUrl: 'http://elsewhere.test/webhook-waiting/7' };

  assert.equal((await post(`${app}/review-requests`, request)).status, 400);
});
