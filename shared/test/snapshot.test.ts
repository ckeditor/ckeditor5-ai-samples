import assert from 'node:assert/strict';
import test from 'node:test';
import { toSnapshotTarget, type DocumentSnapshot } from '../backend/snapshot.js';

const snapshot: DocumentSnapshot = {
  channelId: 'd',
  sessionId: 's',
  version: 5,
  content: { main: '<h1 data-id="browser-id">Old</h1>' },
  selection: {},
  editorConfig: {},
  futureField: { kept: true },
};
const request = { snapshot };

test('the snapshot target carries the snapshot unchanged, and the threads and suggestions in the fields of an export', () => {
  const target = toSnapshotTarget(
    request.snapshot,
    {
      commentThreads: [
        {
          threadId: 't1',
          comments: [{ commentId: 'c1', authorId: 'u2', content: '<p>Why?</p>', createdAt: '2026-09-28T09:15:00.000Z' }],
          context: { type: 'text', value: 'Text' },
          resolvedAt: null,
          unlinkedAt: null,
        },
      ],
      suggestions: [{ id: 's1', type: 'deletion', authorId: 'u1', createdAt: '2026-10-08T18:20:57.107Z', data: null, attributes: {} }],
    },
    'chat-agent',
  );

  assert.deepEqual(target, {
    snapshot: request.snapshot,
    threads: [
      {
        id: 't1',
        author_id: 'u2',
        created_at: '2026-09-28T09:15:00.000Z',
        context: { type: 'text', value: 'Text' },
        resolved_at: null,
        resolved_by: null,
        unlinked_at: null,
      },
    ],
    comments: [{ id: 'c1', thread_id: 't1', content: '<p>Why?</p>', user: { id: 'u2' }, created_at: '2026-09-28T09:15:00.000Z' }],
    suggestions: [
      {
        id: 's1',
        type: 'deletion',
        author_id: 'u1',
        created_at: '2026-10-08T18:20:57.107Z',
        has_comments: false,
        data: null,
        attributes: {},
      },
    ],
  });
});

test('a thread without comments gets the fallback author', () => {
  const target = toSnapshotTarget(snapshot, { commentThreads: [{ threadId: 't1', comments: [] }], suggestions: [] }, 'chat-agent');

  assert.equal(target.threads[0].author_id, 'chat-agent');
});
