import { requestJson } from 'ckeditor5-ai-samples-shared/frontend/request';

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

export function getPageConfig(): Promise<PageConfig> {
  return requestJson('/config');
}

export function sendMessage(request: ChatRequest): Promise<ChatResponse> {
  return requestJson('/chat', { method: 'POST', body: request });
}
