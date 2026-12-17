import { createAssistant, type AssistantFeed } from 'ckeditor5-ai-samples-shared/frontend/assistant';
import { ConversationClient } from 'ckeditor5-ai-samples-shared/frontend/conversation-client';
import { sendMessage, type ConversationTurn, type EditMode, type User } from './api.js';

/**
 * The assistant panel. It sends the message and the chosen mode to the backend. The agent's edits do not come back with
 * the reply: they reach the editor through real-time collaboration while the agent works.
 */
export class LiveChat {
  private readonly user: User;
  private readonly getMode: () => EditMode;
  private readonly conversations: ConversationClient<ConversationTurn>;

  constructor(container: HTMLElement, user: User, getMode: () => EditMode) {
    this.user = user;
    this.getMode = getMode;
    this.conversations = new ConversationClient<ConversationTurn>(user.id);

    createAssistant<ConversationTurn>(container, {
      title: `${user.name.split(' ')[0]}'s assistant`,
      scope: 'Edits the live document',
      send: userMsg => this.send(userMsg),
      showReply: (turn, feed) => this.showReply(turn, feed),
      history: this.conversations.asHistory(),
    });
  }

  private async send(userMsg: string): Promise<ConversationTurn> {
    const reply = await sendMessage({
      conversationId: this.conversations.conversationId,
      userId: this.user.id,
      userMsg,
      mode: this.getMode(),
    });

    this.conversations.setConversationId(reply.conversationId);

    return reply;
  }

  private showReply(turn: ConversationTurn, feed: AssistantFeed): void {
    feed.addReply(turn.assistantMsg);

    if (turn.edited) {
      feed.addNotice(turn.mode === 'suggest' ? 'The changes are in the document as suggestions.' : 'The changes are in the document.');
    }

    if (turn.processingError) {
      feed.addError(turn.processingError);
    }
  }
}
