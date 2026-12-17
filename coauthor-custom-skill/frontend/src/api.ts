import type { Snapshot } from 'ckeditor5-ai-samples-shared/frontend/editing-toolkit';
import { requestJson } from 'ckeditor5-ai-samples-shared/frontend/request';

export type ChatRequest = {
  conversationId?: string;
  userMsg: string;
  snapshot: Snapshot;
};

export type ChatResponse = {
  conversationId: string;
  id: string;
  userMsg: string;
  assistantMsg: string;
  proposal: { snapshot: Snapshot; modifiedHtml: string } | null;
  processingError?: string;
};

export function getPageConfig(): Promise<{ licenseKey: string }> {
  return requestJson('/config');
}

export function sendMessage(request: ChatRequest): Promise<ChatResponse> {
  return requestJson('/chat', { method: 'POST', body: request });
}
