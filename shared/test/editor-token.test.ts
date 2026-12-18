import assert from 'node:assert/strict';
import test from 'node:test';
import { jwtVerify } from 'jose';
import { signAiToken, signEditorToken } from '../backend/editor-token.js';

test('the editor token names the person and lets them write, for the environment', async () => {
  const token = await signEditorToken({ environmentId: 'env-1', accessKey: 'access-key' }, { id: 'user-1', name: 'Demo User' });
  const { payload } = await jwtVerify(token, new TextEncoder().encode('access-key'), { audience: 'env-1' });

  assert.equal(payload.sub, 'user-1');
  assert.deepEqual(payload.user, { name: 'Demo User' });
  assert.deepEqual(payload.auth, { collaboration: { '*': { role: 'writer' } } });
});

test('the editor token also carries the AI permissions of the person, when the editor has CKEditor AI', async () => {
  const token = await signEditorToken({ environmentId: 'env-1', accessKey: 'access-key' }, { id: 'user-1', name: 'Demo User' }, [
    'ai:actions:*',
    'ai:models:agent',
  ]);
  const { payload } = await jwtVerify(token, new TextEncoder().encode('access-key'), { audience: 'env-1' });

  assert.deepEqual(payload.auth, {
    collaboration: { '*': { role: 'writer' } },
    ai: { permissions: ['ai:actions:*', 'ai:models:agent'] },
  });
});

test('the AI token carries only AI permissions, such as the one of an administrator in the backend', async () => {
  const token = await signAiToken({ environmentId: 'env-1', accessKey: 'access-key' }, { id: 'job-1', name: 'Job' }, ['ai:admin']);
  const { payload } = await jwtVerify(token, new TextEncoder().encode('access-key'), { audience: 'env-1' });

  assert.equal(payload.sub, 'job-1');
  assert.deepEqual(payload.auth, { ai: { permissions: ['ai:admin'] } });
});
