import { createChatPanel } from 'ckeditor5-ai-samples-shared/frontend/chat/panel';
import { getConversation, listConversations, sendMessage, type EditMode } from './api.js';

/**
 * The chat panel. It sends the message and the chosen mode to the backend. The agent's edits do not come back with the
 * reply: they reach the editor through real-time collaboration while the agent works.
 */
export function createChat(container: HTMLElement, userId: string, getMode: () => EditMode): void {
  createChatPanel(container, {
    send: (userMsg, conversationId) => sendMessage({ conversationId, userId, userMsg, mode: getMode() }),
    listConversations: () => listConversations(userId),
    getConversation: id => getConversation(id, userId),

    renderReply(turn, { feed }) {
      feed.addAssistantMessage(turn.assistantMsg);

      if (turn.edited) {
        feed.addNotice(turn.mode === 'suggest' ?
          'The changes are in the document as suggestions.' :
          'The changes are in the document.');
      }
    },
  });
}
