import type { ConversationSummary } from 'ckeditor5-ai-samples-shared/frontend/chat/history';
import { requestJson } from 'ckeditor5-ai-samples-shared/frontend/request';

// Mirrors `backend/src/types.ts`.

/** `suggest`: the agent's edits arrive as suggestions. `direct`: they change the text. */
export type EditMode = 'suggest' | 'direct';

export type User = { id: string; name: string };

export type ChatRequest = {
  conversationId?: string;
  userId: string;
  userMsg: string;
  mode: EditMode;
};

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

export type PageConfig = {
  licenseKey: string;
  webSocketUrl: string;
  bundleVersion: string;
  documentId: string;
  users: User[];
};

/** What the page needs from the backend to start the editor. */
export function getPageConfig(): Promise<PageConfig> {
  return requestJson('/config');
}

export function sendMessage(request: ChatRequest): Promise<ChatResponse> {
  return requestJson('/chat', { method: 'POST', body: request });
}

export async function listConversations(userId: string): Promise<ConversationSummary[]> {
  const { conversations } = await requestJson<{ conversations: ConversationSummary[] }>(`/conversations?user=${encodeURIComponent(userId)}`);

  return conversations;
}

export function getConversation(id: string, userId: string): Promise<{ id: string; turns: ConversationTurn[] }> {
  return requestJson(`/conversations/${encodeURIComponent(id)}?user=${encodeURIComponent(userId)}`);
}
