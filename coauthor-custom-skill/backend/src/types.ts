import { snapshotSchema, type DocumentSnapshot } from 'ckeditor5-ai-samples-shared/backend/snapshot';
import { z } from 'zod';

export const chatRequestSchema = z.object({
  conversationId: z.string().min(1).optional(),
  userMsg: z.string().min(1),
  snapshot: snapshotSchema,
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;

export type ChatResponse = {
  conversationId: string;
  id: string;
  userMsg: string;
  assistantMsg: string;
  proposal: {
    snapshot: DocumentSnapshot;
    modifiedHtml: string;
  } | null;
  processingError?: string;
};

export type ConversationTurn = Omit<ChatResponse, 'conversationId'>;
