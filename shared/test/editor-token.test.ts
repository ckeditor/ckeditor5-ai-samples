import assert from 'node:assert/strict';
import test from 'node:test';
import { jwtVerify } from 'jose';
import { signEditorToken } from '../backend/editor-token.js';

test('the editor token names the person and lets them write, for the environment', async () => {
  const token = await signEditorToken({ environmentId: 'env-1', accessKey: 'access-key' }, { id: 'user-1', name: 'Demo User' });
  const { payload } = await jwtVerify(token, new TextEncoder().encode('access-key'), { audience: 'env-1' });

  assert.equal(payload.sub, 'user-1');
  assert.deepEqual(payload.user, { name: 'Demo User' });
  assert.deepEqual(payload.auth, { collaboration: { '*': { role: 'writer' } } });
});
