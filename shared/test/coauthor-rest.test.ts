import assert from 'node:assert/strict';
import test from 'node:test';
import { applySession, type CoauthorRequest } from '../backend/coauthor-rest.js';

test('retries applySession while Coauthor returns apply-unfinished', async () => {
  const calls: Array<{ method: string; path: string; body: unknown }> = [];
  const send: CoauthorRequest = async <T>(method: 'GET' | 'POST', path: string, body?: unknown) => {
    calls.push({ method, path, body });

    if (calls.length < 3) {
      throw new Error('Coauthor POST /sessions/s1/apply failed (HTTP 409): apply-unfinished');
    }

    return {} as T;
  };

  await applySession(send, 's1');

  assert.equal(calls.length, 3);
  assert.deepEqual(calls[0], { method: 'POST', path: '/sessions/s1/apply', body: undefined });
});

test('supports tools/finish endpoint with an empty JSON body', async () => {
  const calls: Array<{ method: string; path: string; body: unknown }> = [];
  const send: CoauthorRequest = async <T>(method: 'GET' | 'POST', path: string, body?: unknown) => {
    calls.push({ method, path, body });

    return {} as T;
  };

  await applySession(send, 's2', { endpoint: 'tools/finish' });

  assert.deepEqual(calls, [{ method: 'POST', path: '/sessions/s2/tools/finish', body: {} }]);
});

test('does not retry non-apply-unfinished errors and stops at maxAttempts', async () => {
  let attempts = 0;
  const failOther: CoauthorRequest = async () => {
    attempts++;
    throw new Error('Coauthor POST /sessions/s1/apply failed (HTTP 500): boom');
  };

  await assert.rejects(() => applySession(failOther, 's1', { maxAttempts: 5 }), /boom/);
  assert.equal(attempts, 1);

  attempts = 0;
  const failUnfinished: CoauthorRequest = async () => {
    attempts++;
    throw new Error('HTTP 409 apply-unfinished');
  };

  await assert.rejects(() => applySession(failUnfinished, 's1', { maxAttempts: 3 }), /apply-unfinished/);
  assert.equal(attempts, 3);
});
