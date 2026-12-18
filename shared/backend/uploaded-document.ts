import type { CollaborationData } from './collaboration-data.js';

export type EditorDocument = { html: string } & CollaborationData;

export type UploadedDocument = {
  content: { data: string };
  users?: Array<{ id: string; name: string }>;
  threads?: Array<Record<string, any>>;
  comments?: Array<Record<string, any>>;
  suggestions?: Array<Record<string, any>>;
};

export function toUploadedDocument(
  { html, commentThreads, suggestions }: EditorDocument,
  users: ReadonlyArray<{ id: string; name: string }> = [],
): UploadedDocument {
  const commented = commentThreads.filter(thread => thread.comments.length > 0);

  return {
    content: { data: html },
    users: [...users],
    threads: commented.map(thread => ({
      id: thread.threadId,
      author_id: thread.comments[0].authorId,
      created_at: thread.comments[0].createdAt,
      context: thread.context ?? null,
      resolved_at: thread.resolvedAt ?? null,
      resolved_by: thread.resolvedBy ?? null,
      unlinked_at: thread.unlinkedAt ?? null,
    })),
    comments: commented.flatMap(thread => thread.comments.map(comment => ({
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
      created_at: suggestion.createdAt ?? new Date().toISOString(),
      has_comments: suggestion.hasComments ?? false,
      data: suggestion.data ?? null,
      attributes: suggestion.attributes ?? {},
    })),
  };
}

export function fromUploadedDocument({ content, threads = [], comments = [], suggestions = [] }: UploadedDocument): EditorDocument {
  const kept = (items: Array<Record<string, any>>) => items.filter(item => !item.deleted_at);
  const keptComments = kept(comments);

  return {
    html: content.data,
    commentThreads: kept(threads)
      .map(thread => ({
        threadId: thread.id as string,
        comments: keptComments.filter(comment => comment.thread_id === thread.id).map(comment => ({
          commentId: comment.id as string,
          authorId: comment.user.id as string,
          content: comment.content as string,
          createdAt: comment.created_at as string,
          attributes: comment.attributes ?? {},
        })),
        context: thread.context ?? null,
        resolvedAt: thread.resolved_at ?? null,
        resolvedBy: thread.resolved_by ?? null,
        unlinkedAt: thread.unlinked_at ?? null,
        attributes: thread.attributes ?? {},
      }))
      .filter(thread => thread.comments.length > 0),
    suggestions: kept(suggestions).map(suggestion => ({
      id: suggestion.id as string,
      type: suggestion.type as string,
      authorId: suggestion.author_id as string,
      createdAt: suggestion.created_at as string,
      hasComments: suggestion.has_comments ?? false,
      data: suggestion.data ?? null,
      attributes: suggestion.attributes ?? {},
    })),
  };
}
