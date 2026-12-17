import type { AssistantHistory, ConversationSummary } from './assistant.js';
import { requestJson } from './request.js';

/**
 * Browser client for `/conversations` endpoints, holding the active conversation ID
 * and exposing an `AssistantHistory` adapter for `createAssistant()`.
 */
export class ConversationClient<Turn extends { userMsg: string }> {
  private currentId: string | undefined;
  private readonly userId: string | undefined;

  constructor(userId?: string) {
    this.userId = userId;
  }

  get conversationId(): string | undefined {
    return this.currentId;
  }

  setConversationId(id: string | undefined): void {
    this.currentId = id;
  }

  async list(): Promise<ConversationSummary[]> {
    const { conversations } = await requestJson<{ conversations: ConversationSummary[] }>(this.withUser('/conversations'));

    return conversations;
  }

  get(id: string): Promise<{ id: string; turns: Turn[] }> {
    return requestJson(this.withUser(`/conversations/${encodeURIComponent(id)}`));
  }

  asHistory(): AssistantHistory<Turn> {
    return {
      list: () => this.list(),
      currentId: () => this.currentId,
      open: async id => {
        const conversation = await this.get(id);

        this.currentId = conversation.id;

        return conversation.turns.map(turn => ({ userMsg: turn.userMsg, reply: turn }));
      },
      startNew: () => {
        this.currentId = undefined;
      },
    };
  }

  private withUser(path: string): string {
    return this.userId ? `${path}?user=${encodeURIComponent(this.userId)}` : path;
  }
}
