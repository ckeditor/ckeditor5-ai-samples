import type { CollaborationData } from 'ckeditor5-ai-samples-shared/frontend/collaboration-data';
import type { ReviewState, Snapshot } from 'ckeditor5-ai-samples-shared/frontend/editing-toolkit';
import { requestJson } from 'ckeditor5-ai-samples-shared/frontend/request';

export type ApplyMode = 'propose' | 'apply' | 'suggest';

export type ChatRequest = {
  conversationId?: string;
  userMsg: string;
  applyMode: ApplyMode;
  snapshot: Snapshot;
  collaborationData: CollaborationData;
};

export type ChatResponse = {
  conversationId: string;
  id: string;
  userMsg: string;
  assistantMsg: string;
  applyMode: ApplyMode;
  proposal: { snapshot: Snapshot; modifiedHtml: string } | null;
  reviewStates?: ReviewState[];
  processingError?: string;
};

export type ConversationTurn = Omit<ChatResponse, 'conversationId'>;

export function getPageConfig(): Promise<{ licenseKey: string }> {
  return requestJson('/config');
}

export function sendMessage(request: ChatRequest): Promise<ChatResponse> {
  return requestJson('/chat', { method: 'POST', body: request });
}

export function saveReview(conversationId: string, turnId: string, states: ReviewState[]): Promise<void> {
  return requestJson(`/conversations/${encodeURIComponent(conversationId)}/turns/${encodeURIComponent(turnId)}/review`, {
    method: 'PUT',
    body: { states },
  });
}
