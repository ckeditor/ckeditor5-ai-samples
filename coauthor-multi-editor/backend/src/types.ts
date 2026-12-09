import { z } from 'zod';
import { EDITOR_IDS, type EditorId } from '../../editor/editors.js';

export type User = { id: string; name: string };

export const chatRequestSchema = z.object({
  conversationId: z.string().min(1).optional(),
  userId: z.string().min(1),
  userMsg: z.string().min(1),
  mode: z.enum(['suggest', 'direct']).default('suggest'),
  focusedEditor: z.enum(EDITOR_IDS).optional(),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;
export type EditMode = ChatRequest['mode'];

export type EditorOutcome = {
  editor: EditorId;
  edited: boolean;
  error?: string;
};

export type ChatResponse = {
  conversationId: string;
  id: string;
  userMsg: string;
  assistantMsg: string;
  mode: EditMode;
  editors: EditorOutcome[];
};

export type ConversationTurn = Omit<ChatResponse, 'conversationId'>;
