import type { CollaborationData } from 'ckeditor5-ai-samples-shared/frontend/collaboration-data';
import type { ReviewState, Snapshot } from 'ckeditor5-ai-samples-shared/frontend/editing-toolkit';
import { requestJson } from 'ckeditor5-ai-samples-shared/frontend/request';

export type User = { id: string; name: string };

export type ChatRequest = {
  conversationId?: string;
  userId: string;
  userMsg: string;
  snapshot: Snapshot;
  collaborationData: CollaborationData;
};

export type ChatResponse = {
  conversationId: string;
  id: string;
  userMsg: string;
  assistantMsg: string;
  proposal: { snapshot: Snapshot; modifiedHtml: string } | null;
  reviewStates?: ReviewState[];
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

export function saveReview(conversationId: string, turnId: string, userId: string, states: ReviewState[]): Promise<void> {
  const path = `/conversations/${encodeURIComponent(conversationId)}/turns/${encodeURIComponent(turnId)}/review`;

  return requestJson(`${path}?user=${encodeURIComponent(userId)}`, { method: 'PUT', body: { states } });
}
