import assert from 'node:assert/strict';
import test from 'node:test';
import { ConversationStore, toModelMessages, type BaseTurn } from '../backend/conversations.js';
import { HttpError } from '../backend/http.js';

type TestTurn = BaseTurn & { edited: boolean };

test('isolates conversations per owner and returns 404 for another owner', () => {
  const store = new ConversationStore<TestTurn>();
  const turn: TestTurn = { id: 't1', userMsg: 'Update intro', assistantMsg: 'Done.', edited: true };

  store.add('c1', 'alex', turn);

  assert.deepEqual(store.list('alex'), [{ id: 'c1', title: 'Update intro' }]);
  assert.deepEqual(store.list('sam'), []);
  assert.deepEqual(store.get('c1', 'alex'), { id: 'c1', turns: [turn] });
  assert.equal(store.findTurn('c1', 't1', 'alex'), turn);

  assert.throws(
    () => store.get('c1', 'sam'),
    (error: unknown) => error instanceof HttpError && error.status === 404,
  );
  assert.throws(
    () => store.findTurn('c1', 't1', 'sam'),
    (error: unknown) => error instanceof HttpError && error.status === 404,
  );
});

test('formats turns into model messages with backend outcome', () => {
  const messages = toModelMessages<TestTurn>([{ id: 't1', userMsg: 'Hi', assistantMsg: 'Updated.', edited: true }], turn =>
    turn.edited ? 'Edits applied.' : 'No edits.',
  );

  assert.deepEqual(messages, [
    { role: 'user', content: 'Hi' },
    { role: 'assistant', content: 'Updated.\n\n[Backend processing outcome: Edits applied.]' },
  ]);
});
