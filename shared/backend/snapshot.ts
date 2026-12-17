import { z } from 'zod';
import { collaborationDataSchema, type CollaborationData } from './collaboration-data.js';

export { collaborationDataSchema, type CollaborationData };

export const snapshotSchema = z.looseObject({
  channelId: z.string(),
  sessionId: z.string().min(1),
  version: z.number().int().nonnegative(),
  content: z.looseObject({ main: z.string().min(1) }),
  selection: z.record(z.string(), z.array(z.object({ start: z.number().int(), end: z.number().int() }))),
  editorConfig: z.record(z.string(), z.unknown()),
});

export type DocumentSnapshot = z.infer<typeof snapshotSchema>;

export type SnapshotTarget = {
  snapshot: Record<string, unknown>;
  threads: Array<Record<string, unknown>>;
  comments: Array<Record<string, unknown>>;
  suggestions: Array<Record<string, unknown>>;
};

export function toSnapshotTarget(
  snapshot: DocumentSnapshot,
  { commentThreads, suggestions }: CollaborationData,
  fallbackAuthorId: string,
): SnapshotTarget {
  return {
    snapshot,
    threads: commentThreads.map(thread => ({
      id: thread.threadId,
      author_id: thread.comments[0]?.authorId ?? fallbackAuthorId,
      created_at: thread.comments[0]?.createdAt,
      context: thread.context ?? null,
      resolved_at: thread.resolvedAt ?? null,
      resolved_by: thread.resolvedBy ?? null,
      unlinked_at: thread.unlinkedAt ?? null,
    })),
    comments: commentThreads.flatMap(thread =>
      thread.comments.map(comment => ({
        id: comment.commentId,
        thread_id: thread.threadId,
        content: comment.content,
        user: { id: comment.authorId },
        created_at: comment.createdAt,
      })),
    ),
    suggestions: suggestions.map(suggestion => ({
      id: suggestion.id,
      type: suggestion.type,
      author_id: suggestion.authorId,
      created_at: suggestion.createdAt,
      has_comments: suggestion.hasComments ?? false,
      data: suggestion.data ?? null,
      attributes: suggestion.attributes ?? {},
    })),
  };
}
