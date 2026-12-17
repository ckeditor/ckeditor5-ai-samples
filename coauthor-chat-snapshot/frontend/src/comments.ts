import { Plugin } from 'ckeditor5';
import { CommentsRepository, type CommentThreadDataJSON } from 'ckeditor5-premium-features';
import { UsersIntegration } from './users.js';

const appData: { commentThreads: Array<CommentThreadDataJSON> } = {
  commentThreads: [
    {
      threadId: 'thread-eligibility',
      comments: [
        {
          commentId: 'comment-eligibility-1',
          authorId: 'user-2',
          content: '<p>Should part-time employees be eligible too?</p>',
          createdAt: new Date('2026-09-28T09:15:00Z'),
          attributes: {},
        },
      ],
      context: { type: 'text', value: 'all full-time employees' },
      unlinkedAt: null,
      resolvedAt: null,
      resolvedBy: null,
      archivedAt: null,
      attributes: {},
    },
    {
      threadId: 'thread-core-hours',
      comments: [
        {
          commentId: 'comment-core-hours-1',
          authorId: 'user-2',
          content: "<p>These core hours don't work well for the APAC team.</p>",
          createdAt: new Date('2026-09-28T10:40:00Z'),
          attributes: {},
        },
      ],
      context: { type: 'text', value: '10:00–15:00 local time' },
      unlinkedAt: null,
      resolvedAt: null,
      resolvedBy: null,
      archivedAt: null,
      attributes: {},
    },
  ],
};

export class CommentsIntegration extends Plugin {
  static get requires() {
    return [UsersIntegration, CommentsRepository] as const;
  }

  init(): void {
    const commentsRepository = this.editor.plugins.get(CommentsRepository);

    for (const commentThread of appData.commentThreads) {
      commentsRepository.addCommentThread(commentThread);
    }
  }
}
