import { z } from 'zod';

export const chatRequestSchema = z.object({
  conversationId: z.string().min(1).optional(),
  userId: z.string().min(1),
  userMsg: z.string().min(1),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;

export type ChatResponse = {
  conversationId: string;
  id: string;
  userMsg: string;
  assistantMsg: string;
  edited: boolean;
  rejectedSections?: string[];
  processingError?: string;
};

export type ConversationTurn = Omit<ChatResponse, 'conversationId'>;
