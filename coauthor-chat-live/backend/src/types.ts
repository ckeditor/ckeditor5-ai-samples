import { z } from 'zod';

export type User = { id: string; name: string };

export const chatRequestSchema = z.object({
  conversationId: z.string().min(1).optional(),
  userId: z.string().min(1),
  userMsg: z.string().min(1),
  mode: z.enum(['suggest', 'direct']).default('suggest'),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;
export type EditMode = ChatRequest['mode'];
export type ChatResponse = {
  conversationId: string;
  id: string;
  userMsg: string;
  assistantMsg: string;
  mode: EditMode;
  edited: boolean;
  processingError?: string;
};

export type ConversationTurn = Omit<ChatResponse, 'conversationId'>;
