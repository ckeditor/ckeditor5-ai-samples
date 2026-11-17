import { z } from 'zod';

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

export const chatRequestSchema = z.object({
  conversationId: z.string().min(1).optional(),
  userMsg: z.string().min(1),
  // What the browser does with the agent's changes: review them, apply them, or add them as suggestions. The backend
  // only stores it, so a conversation loaded from history shows each reply the way it was handled.
  applyMode: z.enum(['propose', 'apply', 'suggest']).default('propose'),
  snapshot: snapshotSchema,
  collaborationData: collaborationDataSchema.default({ commentThreads: [], suggestions: [] }),
});

// The person's decision on each change of a proposal, in the order of the changes in the browser.
export const reviewSchema = z.object({
  states: z.array(z.enum(['pending', 'accepted', 'rejected'])),
});

export type DocumentSnapshot = z.infer<typeof snapshotSchema>;
export type CollaborationData = z.infer<typeof collaborationDataSchema>;
export type ChatRequest = z.infer<typeof chatRequestSchema>;
export type ReviewStates = z.infer<typeof reviewSchema>['states'];
export type ChatResponse = {
  conversationId: string;
  id: string;
  userMsg: string;
  assistantMsg: string;
  applyMode: ChatRequest['applyMode'];
  proposal: {
    snapshot: DocumentSnapshot;
    modifiedHtml: string;
  } | null;
  reviewStates?: ReviewStates;
  processingError?: string;
};

export type ConversationTurn = Omit<ChatResponse, 'conversationId'>;
