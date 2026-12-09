import type { Editor } from 'ckeditor5';
import { createAssistant, type AssistantFeed } from 'ckeditor5-ai-samples-shared/frontend/assistant';
import { captureCollaborationData } from 'ckeditor5-ai-samples-shared/frontend/collaboration-data';
import { ConversationClient } from 'ckeditor5-ai-samples-shared/frontend/conversation-client';
import {
  describeCompareError,
  proposeChanges,
  ReviewStateSaver,
  takeSnapshot,
} from 'ckeditor5-ai-samples-shared/frontend/editing-toolkit';
import { saveReview, sendMessage, type ConversationTurn, type User } from './api.js';

/**
 * Assistant panel for proposing AI edits against browser snapshots and persisting review decisions.
 */
export class ProposeChat {
  private readonly editor: Editor;
  private readonly user: User;
  private readonly conversations: ConversationClient<ConversationTurn>;

  constructor(container: HTMLElement, editor: Editor, user: User) {
    this.editor = editor;
    this.user = user;
    this.conversations = new ConversationClient<ConversationTurn>(user.id);

    createAssistant<ConversationTurn>(container, {
      title: `${user.name.split(' ')[0]}'s assistant`,
      scope: 'Proposes changes · you review them here',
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
      snapshot: takeSnapshot(this.editor),
      collaborationData: captureCollaborationData(this.editor),
    });

    this.conversations.setConversationId(reply.conversationId);

    return reply;
  }

  private showReply(turn: ConversationTurn, feed: AssistantFeed): void {
    if (!turn.proposal) {
      feed.addReply(turn.assistantMsg);
    } else {
      try {
        const conversationId = this.conversations.conversationId!;
        const saver = new ReviewStateSaver(states => saveReview(conversationId, turn.id, this.user.id, states));
        const review = proposeChanges(this.editor, turn.proposal.snapshot, turn.proposal.modifiedHtml, {
          states: turn.reviewStates,
          onStatesChange: saver.save,
        });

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
