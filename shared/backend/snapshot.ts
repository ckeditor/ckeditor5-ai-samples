import { z } from 'zod';

// For the examples where Coauthor works on a snapshot that the browser took (`target.type: 'snapshot'`).

// A CKEditor `DocumentCompareSnapshot`, as produced by `DocumentCompare#makeSnapshot()`. Loose, so fields the editor
// adds later are kept rather than stripped. Only a single-root (`main`) document is supported.
export const snapshotSchema = z.looseObject({
  channelId: z.string(),
  sessionId: z.string().min(1),
  version: z.number().int().nonnegative(),
  content: z.looseObject({ main: z.string().min(1) }),
  selection: z.record(z.string(), z.array(z.object({ start: z.number().int(), end: z.number().int() }))),
  editorConfig: z.record(z.string(), z.unknown()),
});

// The comment threads and suggestions that the markers in the snapshot HTML name, as the editor gives them
// (`CommentsRepository#getCommentThreads()` and `TrackChanges#getSuggestions()` with `toJSON: true`). Coauthor
// needs them to load the document with its comments and suggestions in place.
const commentSchema = z.looseObject({
  commentId: z.string(),
  authorId: z.string(),
  content: z.string(),
  createdAt: z.string(),
});

const commentThreadSchema = z.looseObject({
  threadId: z.string(),
  comments: z.array(commentSchema),
  context: z.unknown().optional(),
  resolvedAt: z.string().nullable().optional(),
  resolvedBy: z.string().nullable().optional(),
  unlinkedAt: z.string().nullable().optional(),
});

const suggestionSchema = z.looseObject({
  id: z.string(),
  type: z.string(),
  authorId: z.string(),
  createdAt: z.string(),
  hasComments: z.boolean().optional(),
  data: z.unknown().optional(),
  attributes: z.record(z.string(), z.unknown()).optional(),
});

export const collaborationDataSchema = z.object({
  commentThreads: z.array(commentThreadSchema),
  suggestions: z.array(suggestionSchema),
});

export type DocumentSnapshot = z.infer<typeof snapshotSchema>;
export type CollaborationData = z.infer<typeof collaborationDataSchema>;

// The snapshot that the browser took, sent unchanged, with the threads, comments and suggestions that its markers name,
// in the snake_case fields of a Cloud Services document export.
export type SnapshotTarget = {
  snapshot: Record<string, unknown>;
  threads: Array<Record<string, unknown>>;
  comments: Array<Record<string, unknown>>;
  suggestions: Array<Record<string, unknown>>;
};

/**
 * Returns the target of a session on the browser's snapshot: the snapshot unchanged, and the comment threads, comments
 * and suggestions that its markers name. A snapshot holds only the markers, so the rest goes next to it, in the fields
 * of a Cloud Services document export.
 *
 * `fallbackAuthorId` is the author of a thread that has no comments.
 */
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
    comments: commentThreads.flatMap(thread => thread.comments.map(comment => ({
      id: comment.commentId,
      thread_id: thread.threadId,
      content: comment.content,
      user: { id: comment.authorId },
      created_at: comment.createdAt,
    }))),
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
