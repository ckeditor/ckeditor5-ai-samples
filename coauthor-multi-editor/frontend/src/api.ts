import { requestJson } from 'ckeditor5-ai-samples-shared/frontend/request';
import type { EditorId } from '../../editor/editors.js';

export type EditMode = 'suggest' | 'direct';

export type User = { id: string; name: string };

export type ChatRequest = {
  conversationId?: string;
  userId: string;
  userMsg: string;
  mode: EditMode;
  focusedEditor?: EditorId;
};

export type EditorOutcome = { editor: EditorId; edited: boolean; error?: string };

export type ChatResponse = {
  conversationId: string;
  id: string;
  userMsg: string;
  assistantMsg: string;
  mode: EditMode;
  editors: EditorOutcome[];
};

export type ConversationTurn = Omit<ChatResponse, 'conversationId'>;

export type PageConfig = {
  licenseKey: string;
  webSocketUrl: string;
  users: User[];
};

export function getPageConfig(): Promise<PageConfig> {
  return requestJson('/config');
}

export function sendMessage(request: ChatRequest): Promise<ChatResponse> {
  return requestJson('/chat', { method: 'POST', body: request });
}
