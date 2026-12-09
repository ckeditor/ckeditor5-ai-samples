import { createAssistant, type AssistantFeed } from 'ckeditor5-ai-samples-shared/frontend/assistant';
import { ConversationClient } from 'ckeditor5-ai-samples-shared/frontend/conversation-client';
import { EDITORS, type EditorId } from '../../editor/editors.js';
import { sendMessage, type ConversationTurn, type EditMode, type User } from './api.js';

export type MultiEditorAssistantOptions = {
  container: HTMLElement;
  user: User;
  getMode: () => EditMode;
  getFocusedEditor: () => EditorId | undefined;
};

/**
 * Single assistant panel shared across all editors on the page.
 * Tracks conversation state via `ConversationClient` and renders per-editor outcomes.
 */
export class MultiEditorAssistant {
  private readonly user: User;
  private readonly getMode: () => EditMode;
  private readonly getFocusedEditor: () => EditorId | undefined;
  private readonly conversations: ConversationClient<ConversationTurn>;

  constructor({ container, user, getMode, getFocusedEditor }: MultiEditorAssistantOptions) {
    this.user = user;
    this.getMode = getMode;
    this.getFocusedEditor = getFocusedEditor;
    this.conversations = new ConversationClient<ConversationTurn>(user.id);

    createAssistant<ConversationTurn>(container, {
      title: `${user.name.split(' ')[0]}'s assistant`,
      scope: `One assistant for the ${EDITORS.length} documents`,
      placeholder: 'Ask for a change to one or more documents',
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
      focusedEditor: this.getFocusedEditor(),
    });

    this.conversations.setConversationId(reply.conversationId);

    return reply;
  }

  private showReply(turn: ConversationTurn, feed: AssistantFeed): 'done' | 'rejected' {
    feed.addReply(turn.assistantMsg);

    for (const { editor, edited, error } of turn.editors) {
      const title = EDITORS.find(({ id }) => id === editor)!.title;

      if (error) {
        feed.addError(`${title}: ${error}`);
      } else if (edited) {
        feed.addNotice(turn.mode === 'suggest'
          ? `${title}: the changes are in the document as suggestions.`
          : `${title}: the changes are in the document.`);
      }
    }

    const failed = turn.editors.some(outcome => outcome.error);
    const applied = turn.editors.some(outcome => outcome.edited);

    return failed && !applied ? 'rejected' : 'done';
  }
}
