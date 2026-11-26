import { z } from 'zod';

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

export type CollaborationData = z.infer<typeof collaborationDataSchema>;
