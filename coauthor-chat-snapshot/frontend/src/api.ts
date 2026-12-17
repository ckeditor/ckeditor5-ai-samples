import type { CollaborationData } from 'ckeditor5-ai-samples-shared/frontend/collaboration-data';
import type { ReviewState, Snapshot } from 'ckeditor5-ai-samples-shared/frontend/editing-toolkit';
import { requestJson } from 'ckeditor5-ai-samples-shared/frontend/request';

// Mirrors `backend/src/types.ts`.

/**
 * What happens with the agent's changes:
 *
 * * `propose`: the Proposed changes UI shows them, and the person decides on each one.
 * * `apply`: they go into the document at once.
 * * `suggest`: they go into the document at once, as suggestions.
 */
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
  // The snapshot comes back as the browser sent it, so the reply can be compared with it later too.
  proposal: { snapshot: Snapshot; modifiedHtml: string } | null;
  // The person's decision on each proposed change, saved with `saveReview()`.
  reviewStates?: ReviewState[];
  processingError?: string;
};

export type ConversationTurn = Omit<ChatResponse, 'conversationId'>;

/** What the page needs from the backend to start the editor. */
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
