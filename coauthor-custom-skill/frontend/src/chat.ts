import type { Editor } from 'ckeditor5';
import { createAssistant, type AssistantFeed } from 'ckeditor5-ai-samples-shared/frontend/assistant';
import { describeCompareError, proposeChanges, takeSnapshot } from 'ckeditor5-ai-samples-shared/frontend/editing-toolkit';
import { sendMessage, type ChatResponse } from './api.js';

export class CatalogChat {
  private readonly editor: Editor;
  private conversationId: string | undefined;

  constructor(container: HTMLElement, editor: Editor) {
    this.editor = editor;

    createAssistant<ChatResponse>(container, {
      title: 'Assistant',
      scope: 'Knows the product card · you review its changes',
      send: userMsg => this.send(userMsg),
      showReply: (turn, feed) => this.showReply(turn, feed),
    });
  }

  private async send(userMsg: string): Promise<ChatResponse> {
    const reply = await sendMessage({ conversationId: this.conversationId, userMsg, snapshot: takeSnapshot(this.editor) });

    this.conversationId = reply.conversationId;

    return reply;
  }

  private showReply(turn: ChatResponse, feed: AssistantFeed): void {
    if (!turn.proposal) {
      feed.addReply(turn.assistantMsg);
    } else {
      try {
        const review = proposeChanges(this.editor, turn.proposal.snapshot, turn.proposal.modifiedHtml);

        feed.addReply(turn.assistantMsg, review);

        if (!review) {
          feed.addNotice('The reply has no changes to review.');
        }
      } catch (error) {
        feed.addReply(turn.assistantMsg);
        feed.addError(`Could not show the proposed changes: ${describeCompareError(error)}`);
        console.error(error);
      }
    }

    if (turn.processingError) {
      feed.addError(turn.processingError);
    }
  }
}
