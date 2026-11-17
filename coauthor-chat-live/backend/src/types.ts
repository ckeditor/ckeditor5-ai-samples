import { z } from 'zod';

/** A person who uses the page. Their agent works in the document as their assistant. */
export type User = { id: string; name: string };

export const chatRequestSchema = z.object({
  conversationId: z.string().min(1).optional(),
  // The person who sends the message.
  userId: z.string().min(1),
  userMsg: z.string().min(1),
  // How the agent's edits reach the document: as suggestions, or as direct changes.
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
  // Whether the agent changed the document. The changes are in the document already.
  edited: boolean;
  processingError?: string;
};

export type ConversationTurn = Omit<ChatResponse, 'conversationId'>;
