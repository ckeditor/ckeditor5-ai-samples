import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { createJsonApp, handleErrors } from '../backend/http.js';
import { addConversationRoutes, addRtcRoutes, requireUser } from '../backend/routes.js';

const USERS = [
  { id: 'alex', name: 'Alex Kim' },
  { id: 'sam', name: 'Sam Lee' },
];

test('requireUser returns matching user or throws 400', () => {
  assert.deepEqual(requireUser(USERS, 'alex'), USERS[0]);
  assert.throws(() => requireUser(USERS, 'unknown'), /Unknown user/);
});

test('addRtcRoutes and addConversationRoutes wire /config, /token, and /conversations', async t => {
  const app = createJsonApp();

  addRtcRoutes(app, {
    pageConfig: { documentId: 'doc-1', users: USERS },
    users: USERS,
    signEditorToken: async user => `token-${user.id}`,
  });
  addConversationRoutes(app, {
    users: USERS,
    list: user => [{ id: 'c1', title: `Chat for ${user.id}` }],
    get: (id, user) => ({ id, turns: [{ owner: user.id }] }),
  });
  app.use(handleErrors);

  const server = app.listen(0);
  t.after(() => server.close());

  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const config = await fetch(`${base}/config`).then(r => r.json());
  assert.deepEqual(config, { documentId: 'doc-1', users: USERS });

  const token = await fetch(`${base}/token?user=alex`).then(r => r.text());
  assert.equal(token, 'token-alex');

  const badUser = await fetch(`${base}/token?user=nobody`);
  assert.equal(badUser.status, 400);

  const list = await fetch(`${base}/conversations?user=sam`).then(r => r.json());
  assert.deepEqual(list, { conversations: [{ id: 'c1', title: 'Chat for sam' }] });

  const conversation = await fetch(`${base}/conversations/c1?user=sam`).then(r => r.json());
  assert.deepEqual(conversation, { id: 'c1', turns: [{ owner: 'sam' }] });
});
