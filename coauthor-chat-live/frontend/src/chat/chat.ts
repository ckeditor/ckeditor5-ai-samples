import { getConversation, listConversations, sendMessage, type ConversationTurn, type EditMode } from '../api.js';
import { ChatFeed } from './feed.js';
import { ChatHistory } from './history.js';
import { ChatPrompt } from './prompt.js';

/**
 * The chat panel. It sends the message and the chosen mode to the backend. The agent's edits do not come back with the
 * reply: they reach the editor through real-time collaboration while the agent works.
 */
export function createChat(container: HTMLElement, userId: string, getMode: () => EditMode): void {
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
      const turn = await sendMessage({ conversationId, userId, userMsg, mode: getMode() });

      conversationId = turn.conversationId;
      hideLoader();
      renderAssistantTurn(turn);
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
      const conversation = await getConversation(id, userId);

      hideLoader();
      conversationId = conversation.id;

      for (const turn of conversation.turns) {
        feed.addUserMessage(turn.userMsg);
        renderAssistantTurn(turn);
      }
    } catch (error) {
      hideLoader();
      feed.addError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function renderAssistantTurn(turn: ConversationTurn): void {
    feed.addAssistantMessage(turn.assistantMsg);

    if (turn.edited) {
      feed.addNotice(turn.mode === 'suggest' ?
        'The changes are in the document as suggestions.' :
        'The changes are in the document.');
    }

    if (turn.processingError) {
      feed.addError(turn.processingError);
    }
  }

  async function openHistory(): Promise<void> {
    history.element.hidden = false;
    historyButton.classList.add('is-on');
    history.showLoading();

    try {
      history.render((await listConversations(userId)).reverse(), conversationId);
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

function createHeaderButton(label: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;

  return button;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
