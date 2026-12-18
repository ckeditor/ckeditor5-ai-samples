import assert from 'node:assert/strict';
import test from 'node:test';
import { fromUploadedDocument, toUploadedDocument, type EditorDocument } from '../backend/uploaded-document.js';

const document: EditorDocument = {
  html: '<p>Text</p>',
  commentThreads: [
    {
      threadId: 'thread-1',
      comments: [{ commentId: 'comment-1', authorId: 'marta', content: '<p>Check this.</p>', createdAt: '2026-09-30T08:15:00.000Z' }],
    },
    { threadId: 'suggestion-1', comments: [] },
  ],
  suggestions: [{ id: 'suggestion-1', type: 'insertion', authorId: 'marta', createdAt: '2026-09-30T08:20:00.000Z' }],
};

test('toUploadedDocument gives the fields of a Cloud Services export, without the empty threads', () => {
  const upload = toUploadedDocument(document, [{ id: 'marta', name: 'Marta Nowak' }]);

  assert.deepEqual(upload.content, { data: '<p>Text</p>' });
  assert.deepEqual(upload.users, [{ id: 'marta', name: 'Marta Nowak' }]);
  assert.deepEqual(upload.threads?.map(thread => [thread.id, thread.author_id, thread.created_at]), [
    ['thread-1', 'marta', '2026-09-30T08:15:00.000Z'],
  ]);
  assert.deepEqual(upload.comments, [{
    id: 'comment-1', thread_id: 'thread-1', content: '<p>Check this.</p>', user: { id: 'marta' }, created_at: '2026-09-30T08:15:00.000Z',
  }]);
  assert.deepEqual(upload.suggestions?.map(suggestion => [suggestion.id, suggestion.author_id, suggestion.has_comments]), [
    ['suggestion-1', 'marta', false],
  ]);
});

test('fromUploadedDocument gives the fields of the editor, without what the agent removed', () => {
  const upload = toUploadedDocument(document);
  const returned = fromUploadedDocument({
    content: { data: '<p>New text</p>' },
    threads: [...upload.threads!, { id: 'thread-removed', author_id: 'marta', deleted_at: '2026-11-23T10:00:00.000Z' }],
    comments: [...upload.comments!, { id: 'comment-removed', thread_id: 'thread-1', user: { id: 'marta' }, deleted_at: '2026-11-23T10:00:00.000Z' }],
    suggestions: [
      ...upload.suggestions!,
      { id: 'suggestion-2', type: 'deletion', author_id: 'assistant', created_at: '2026-11-23T10:00:00.000Z' },
      { id: 'suggestion-removed', type: 'insertion', author_id: 'assistant', created_at: '2026-11-23T10:00:00.000Z', deleted_at: '2026-11-23T10:01:00.000Z' },
    ],
  });

  assert.equal(returned.html, '<p>New text</p>');
  assert.deepEqual(returned.commentThreads.map(thread => [thread.threadId, thread.comments.map(comment => comment.commentId)]), [
    ['thread-1', ['comment-1']],
  ]);
  assert.deepEqual(returned.suggestions.map(suggestion => [suggestion.id, suggestion.authorId]), [
    ['suggestion-1', 'marta'],
    ['suggestion-2', 'assistant'],
  ]);
});
