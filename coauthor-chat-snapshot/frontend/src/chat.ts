import type { Editor } from 'ckeditor5';
import { createAssistant, type AssistantFeed } from 'ckeditor5-ai-samples-shared/frontend/assistant';
import { captureCollaborationData } from 'ckeditor5-ai-samples-shared/frontend/collaboration-data';
import { ConversationClient } from 'ckeditor5-ai-samples-shared/frontend/conversation-client';
import {
  applyChanges,
  describeCompareError,
  proposeChanges,
  ReviewStateSaver,
  takeSnapshot,
} from 'ckeditor5-ai-samples-shared/frontend/editing-toolkit';
import { saveReview, sendMessage, type ApplyMode, type ConversationTurn } from './api.js';

type Proposal = NonNullable<ConversationTurn['proposal']>;

/**
 * The assistant panel. It sends a snapshot of the document with each message. A reply that changes the document comes
 * back with the agent's HTML: the panel proposes the changes for review, or applies them at once.
 */
export class SnapshotChat {
  private readonly editor: Editor;
  private readonly getApplyMode: () => ApplyMode;
  private readonly conversations = new ConversationClient<ConversationTurn>();

  constructor(container: HTMLElement, editor: Editor, getApplyMode: () => ApplyMode) {
    this.editor = editor;
    this.getApplyMode = getApplyMode;

    createAssistant<ConversationTurn>(container, {
      title: 'Assistant',
      scope: 'Edits a snapshot of the document',
      send: userMsg => this.send(userMsg),
      showReply: (turn, feed, { isNew }) => this.showReply(turn, feed, isNew),
      history: this.conversations.asHistory(),
    });
  }

  private async send(userMsg: string): Promise<ConversationTurn> {
    const reply = await sendMessage({
      conversationId: this.conversations.conversationId,
      userMsg,
      applyMode: this.getApplyMode(),
      snapshot: takeSnapshot(this.editor),
      collaborationData: captureCollaborationData(this.editor),
    });

    this.conversations.setConversationId(reply.conversationId);

    return reply;
  }

  private showReply(turn: ConversationTurn, feed: AssistantFeed, isNew: boolean): void {
    if (!turn.proposal) {
      feed.addReply(turn.assistantMsg);
    } else if (turn.applyMode === 'propose') {
      this.showProposal(turn, turn.proposal, feed);
    } else {
      this.showApplied(turn, turn.proposal, feed, isNew);
    }

    if (turn.processingError) {
      feed.addError(turn.processingError);
    }
  }

  private showProposal(turn: ConversationTurn, { snapshot, modifiedHtml }: Proposal, feed: AssistantFeed): void {
    try {
      const conversationId = this.conversations.conversationId!;
      const saver = new ReviewStateSaver(states => saveReview(conversationId, turn.id, states));
      const review = proposeChanges(this.editor, snapshot, modifiedHtml, {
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

  private showApplied(turn: ConversationTurn, { snapshot, modifiedHtml }: Proposal, feed: AssistantFeed, isNew: boolean): void {
    feed.addReply(turn.assistantMsg);

    try {
      if (isNew) {
        applyChanges(this.editor, snapshot, modifiedHtml, { asSuggestions: turn.applyMode === 'suggest' });
      }

      feed.addNotice(
        turn.applyMode === 'suggest' ? 'The changes were added to the document as suggestions.' : 'The changes were applied to the document.',
      );
    } catch (error) {
      feed.addError(`Could not apply the changes: ${describeCompareError(error)}`);
      console.error(error);
    }
  }
}
