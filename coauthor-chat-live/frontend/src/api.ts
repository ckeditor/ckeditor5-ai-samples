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

export type ConversationSummary = { id: string; title: string };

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

export async function sendMessage(request: ChatRequest): Promise<ChatResponse> {
  return requestJson('/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
}

export async function listConversations(userId: string): Promise<ConversationSummary[]> {
  const { conversations } = await requestJson<{ conversations: ConversationSummary[] }>(`/conversations?user=${encodeURIComponent(userId)}`);

  return conversations;
}

export function getConversation(id: string, userId: string): Promise<{ id: string; turns: ConversationTurn[] }> {
  return requestJson(`/conversations/${encodeURIComponent(id)}?user=${encodeURIComponent(userId)}`);
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);

  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(body?.error ?? `Request failed (HTTP ${response.status}).`);
  }

  return response.json();
}
