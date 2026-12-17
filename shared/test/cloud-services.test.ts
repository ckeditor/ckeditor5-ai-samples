import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { callCloudServicesApi, signCloudServicesRequest } from '../backend/cloud-services.js';

test('a call to the REST API of Cloud Services is signed with the API secret', async t => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: URL, init: RequestInit) => {
    calls.push({ url: String(url), init });
    return new Response(null, { status: 201 });
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = realFetch;
  });

  const response = await callCloudServicesApi(
    { url: 'https://example.cke-cs.com', environmentId: 'env', apiSecret: 'secret' },
    'POST',
    '/editors',
    { a: 1 },
  );

  assert.equal(response.status, 201);
  assert.equal(calls[0].url, 'https://example.cke-cs.com/api/v5/env/editors');
  const headers = calls[0].init.headers as Record<string, string>;
  const timestamp = Number(headers['X-CS-Timestamp']);
  assert.equal(calls[0].init.body, '{"a":1}');
  assert.equal(
    headers['X-CS-Signature'],
    createHmac('sha256', 'secret').update(`POST/api/v5/env/editors${timestamp}{"a":1}`).digest('hex'),
  );
  assert.equal(
    signCloudServicesRequest('secret', 'DELETE', '/api/v5/env/storage/a', 1, ''),
    createHmac('sha256', 'secret').update('DELETE/api/v5/env/storage/a1').digest('hex'),
  );
});
