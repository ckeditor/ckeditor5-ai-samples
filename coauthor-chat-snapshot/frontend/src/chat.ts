import type { Editor } from 'ckeditor5';
import { createChatPanel } from 'ckeditor5-ai-samples-shared/frontend/chat/panel';
import type { ChatFeed } from 'ckeditor5-ai-samples-shared/frontend/chat/feed';
import { captureCollaborationData } from 'ckeditor5-ai-samples-shared/frontend/collaboration-data';
import {
  applyChanges,
  describeCompareError,
  proposeChanges,
  takeSnapshot,
  type ReviewState,
} from 'ckeditor5-ai-samples-shared/frontend/editing-toolkit';
import {
  getConversation,
  listConversations,
  saveReview,
  sendMessage,
  type ApplyMode,
  type ConversationTurn,
} from './api.js';
import { createSelectionPreview } from './selection.js';

type Proposal = NonNullable<ConversationTurn['proposal']>;

/**
 * The chat panel. It sends a snapshot of the document with each message. A reply that changes the document comes back
 * with the agent's HTML: the chat proposes the changes for review, or applies them at once.
 */
export function createChat(container: HTMLElement, editor: Editor, getApplyMode: () => ApplyMode): void {
  const selection = editor.model.document.selection;

  createChatPanel(container, {
    promptContext: createSelectionPreview(editor),
    // The snapshot goes to the backend with the message. The reply is compared with this snapshot.
    send: (userMsg, conversationId) => sendMessage({
      conversationId,
      userMsg,
      applyMode: getApplyMode(),
      // The model keeps its selection when focus moves to the chat. Capture it at send time.
      snapshot: takeSnapshot(editor, selection.isCollapsed ? undefined : { selection: selection.getRanges() }),
      collaborationData: captureCollaborationData(editor),
    }),
    listConversations,
    getConversation,

    // Only a new reply is applied: one from history was applied when it arrived.
    renderReply(turn, { feed, conversationId, isNew }) {
      if (!turn.proposal) {
        feed.addAssistantMessage(turn.assistantMsg);
      } else if (turn.applyMode === 'propose') {
        renderProposal(feed, conversationId, turn, turn.proposal);
      } else {
        renderApplied(feed, turn, turn.proposal, isNew);
      }
    },
  });

  function renderProposal(feed: ChatFeed, conversationId: string, turn: ConversationTurn, { snapshot, modifiedHtml }: Proposal): void {
    try {
      // The saved decisions come back with the turn, so a change that the person applied is not offered again. A pending
      // change from an earlier editing session shows as outdated.
      const review = proposeChanges(editor, snapshot, modifiedHtml, {
        states: turn.reviewStates,
        onStatesChange: createReviewSaver(conversationId, turn.id),
      });

      feed.addAssistantMessage(turn.assistantMsg, review);

      if (!review) {
        feed.addNotice('The reply has no changes to review.');
      }
    } catch (error) {
      feed.addAssistantMessage(turn.assistantMsg);
      feed.addError(`Could not show the proposed changes: ${describeCompareError(error)}`);
      console.error(error);
    }
  }

  function renderApplied(feed: ChatFeed, turn: ConversationTurn, { snapshot, modifiedHtml }: Proposal, isNew: boolean): void {
    feed.addAssistantMessage(turn.assistantMsg);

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

/**
 * Saves the decisions on the changes of one reply. "Apply all" changes many at once, so only the latest decisions are
 * sent, one request at a time.
 */
function createReviewSaver(conversationId: string, turnId: string): (states: ReviewState[]) => void {
  let pending: ReviewState[] | null = null;
  let saving = false;

  return async states => {
    pending = states;

    if (saving) {
      return;
    }

    saving = true;

    while (pending) {
      const next = pending;
      pending = null;
      await saveReview(conversationId, turnId, next).catch(error => console.error('Could not save the review.', error));
    }

    saving = false;
  };
}
