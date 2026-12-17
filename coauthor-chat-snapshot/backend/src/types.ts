import { collaborationDataSchema, snapshotSchema, type DocumentSnapshot } from 'ckeditor5-ai-samples-shared/backend/snapshot';
import { z } from 'zod';

export const chatRequestSchema = z.object({
  conversationId: z.string().min(1).optional(),
  userMsg: z.string().min(1),
  applyMode: z.enum(['propose', 'apply', 'suggest']).default('propose'),
  snapshot: snapshotSchema,
  collaborationData: collaborationDataSchema.default({ commentThreads: [], suggestions: [] }),
});

export const reviewSchema = z.object({
  states: z.array(z.enum(['pending', 'accepted', 'rejected'])),
});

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
