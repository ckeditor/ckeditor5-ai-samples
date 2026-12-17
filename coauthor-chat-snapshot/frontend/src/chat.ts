import type { Editor } from 'ckeditor5';
import { createAssistant, type AssistantFeed } from 'ckeditor5-ai-samples-shared/frontend/assistant';
import { ConversationClient } from 'ckeditor5-ai-samples-shared/frontend/conversation-client';
import { captureCollaborationData } from 'ckeditor5-ai-samples-shared/frontend/collaboration-data';
import {
  applyChanges,
  describeCompareError,
  proposeChanges,
  ReviewStateSaver,
  takeSnapshot,
} from 'ckeditor5-ai-samples-shared/frontend/editing-toolkit';
import { saveReview, sendMessage, type ApplyMode, type ConversationTurn } from './api.js';
import { createSelectionPreview } from './selection.js';

type Proposal = NonNullable<ConversationTurn['proposal']>;

/**
 * The chat panel. It sends a snapshot of the document with each message. A reply that changes the document comes back
 * with the agent's HTML: the chat proposes the changes for review, or applies them at once.
 */
export function createChat(container: HTMLElement, editor: Editor, getApplyMode: () => ApplyMode): void {
  const selection = editor.model.document.selection;
  const conversations = new ConversationClient<ConversationTurn>();

  createAssistant<ConversationTurn>(container, {
    title: 'Assistant',
    placeholder: 'Ask about the policy or selection',
    promptContext: createSelectionPreview(editor),
    history: conversations.asHistory(),
    async send(userMsg) {
      const reply = await sendMessage({
        conversationId: conversations.conversationId,
        userMsg,
        applyMode: getApplyMode(),
        // The model keeps its selection when focus moves to the chat. Capture it at send time.
        snapshot: takeSnapshot(editor, selection.isCollapsed ? undefined : { selection: selection.getRanges() }),
        collaborationData: captureCollaborationData(editor),
      });

      conversations.setConversationId(reply.conversationId);

      return reply;
    },
    // Only a new reply is applied. History shows what happened when it arrived.
    showReply(turn, feed, { isNew }) {
      if (!turn.proposal) {
        feed.addReply(turn.assistantMsg);
      } else if (turn.applyMode === 'propose') {
        renderProposal(feed, conversations.conversationId!, turn, turn.proposal);
      } else {
        renderApplied(feed, turn, turn.proposal, isNew);
      }

      if (turn.processingError) feed.addError(turn.processingError);
    },
  });

  function renderProposal(feed: AssistantFeed, conversationId: string, turn: ConversationTurn, { snapshot, modifiedHtml }: Proposal): void {
    try {
      // The saved decisions come back with the turn, so a change that the person applied is not offered again. A pending
      // change from an earlier editing session shows as outdated.
      const saver = new ReviewStateSaver(states => saveReview(conversationId, turn.id, states));
      const review = proposeChanges(editor, snapshot, modifiedHtml, {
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

  function renderApplied(feed: AssistantFeed, turn: ConversationTurn, { snapshot, modifiedHtml }: Proposal, isNew: boolean): void {
    feed.addReply(turn.assistantMsg);

    try {
      if (isNew) {
        applyChanges(editor, snapshot, modifiedHtml, { asSuggestions: turn.applyMode === 'suggest' });
      }

      feed.addNotice(turn.applyMode === 'suggest' ?
        'The changes were added to the document as suggestions.' :
        'The changes were applied to the document.');
    } catch (error) {
      feed.addError(`Could not apply the changes: ${describeCompareError(error)}`);
      console.error(error);
    }
  }
}
