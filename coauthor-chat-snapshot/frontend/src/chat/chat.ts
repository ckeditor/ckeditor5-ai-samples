import type { Editor } from 'ckeditor5';
import {
  applyChanges,
  describeCompareError,
  proposeChanges,
  takeSnapshot,
  type ReviewState,
} from '../editing-toolkit.js';
import {
  getConversation,
  listConversations,
  saveReview,
  sendMessage,
  type ApplyMode,
  type ConversationTurn,
} from '../api.js';
import { captureCollaborationData } from '../collaboration-data.js';
import { ChatFeed } from './feed.js';
import { ChatHistory } from './history.js';
import { ChatPrompt } from './prompt.js';

type Proposal = NonNullable<ConversationTurn['proposal']>;

export function createChat(container: HTMLElement, editor: Editor, getApplyMode: () => ApplyMode): void {
  let conversationId: string | undefined;

  const header = document.createElement('div');
  header.className = 'chat-header';

  const title = document.createElement('h2');
  title.textContent = 'AI chat';

  const historyButton = createHeaderButton('History');
  const newChatButton = createHeaderButton('New chat');

  const actions = document.createElement('div');
  actions.className = 'chat-header__actions';
  actions.append(historyButton, newChatButton);
  header.append(title, actions);

  const feed = new ChatFeed();
  const history = new ChatHistory(id => loadConversation(id));
  const prompt = new ChatPrompt(userMsg => send(userMsg));

  container.append(header, history.element, feed.element, prompt.element);

  historyButton.addEventListener('click', () => {
    if (history.isOpen) {
      closeHistory();
    } else {
      openHistory();
    }
  });

  newChatButton.addEventListener('click', () => {
    conversationId = undefined;
    feed.clear();
    closeHistory();
  });

  async function send(userMsg: string): Promise<void> {
    closeHistory();
    feed.addUserMessage(userMsg);
    setBusy(true);
    const hideLoader = feed.showLoader();

    try {
      // The snapshot goes to the backend with the message. The reply is compared with this snapshot.
      const turn = await sendMessage({
        conversationId,
        userMsg,
        applyMode: getApplyMode(),
        snapshot: takeSnapshot(editor),
        collaborationData: captureCollaborationData(editor),
      });

      conversationId = turn.conversationId;
      hideLoader();
      renderAssistantTurn(turn, { isNew: true });
    } catch (error) {
      hideLoader();
      feed.addError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function loadConversation(id: string): Promise<void> {
    closeHistory();
    feed.clear();
    setBusy(true);
    const hideLoader = feed.showLoader('Loading conversation');

    try {
      const conversation = await getConversation(id);

      hideLoader();
      conversationId = conversation.id;

      for (const turn of conversation.turns) {
        feed.addUserMessage(turn.userMsg);
        renderAssistantTurn(turn, { isNew: false });
      }
    } catch (error) {
      hideLoader();
      feed.addError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  // A reply renders the same whether it just arrived or comes from history. Only a new reply is applied: one from history
  // was applied when it arrived.
  function renderAssistantTurn(turn: ConversationTurn, { isNew }: { isNew: boolean }): void {
    if (!turn.proposal) {
      feed.addAssistantMessage(turn.assistantMsg);
    } else if (turn.applyMode === 'propose') {
      renderProposal(turn, turn.proposal);
    } else {
      renderApplied(turn, turn.proposal, isNew);
    }

    if (turn.processingError) {
      feed.addError(turn.processingError);
    }
  }

  function renderProposal(turn: ConversationTurn, { snapshot, modifiedHtml }: Proposal): void {
    try {
      // The saved decisions come back with the turn, so a change that the person applied is not offered again. A pending
      // change from an earlier editing session shows as outdated.
      const review = proposeChanges(editor, snapshot, modifiedHtml, {
        states: turn.reviewStates,
        onStatesChange: createReviewSaver(conversationId!, turn.id),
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

  function renderApplied(turn: ConversationTurn, { snapshot, modifiedHtml }: Proposal, isNew: boolean): void {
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

  async function openHistory(): Promise<void> {
    history.element.hidden = false;
    historyButton.classList.add('is-on');
    history.showLoading();

    try {
      history.render((await listConversations()).reverse(), conversationId);
    } catch (error) {
      history.showError(errorMessage(error));
    }
  }

  function closeHistory(): void {
    history.element.hidden = true;
    historyButton.classList.remove('is-on');
  }

  function setBusy(busy: boolean): void {
    prompt.setBusy(busy);
    historyButton.disabled = busy;
    newChatButton.disabled = busy;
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

function createHeaderButton(label: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;

  return button;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
