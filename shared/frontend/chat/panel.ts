import { ChatFeed } from './feed.js';
import { ChatHistory, type ConversationSummary } from './history.js';
import { ChatPrompt } from './prompt.js';

/** What every turn of a chat holds. Each example adds what happened with the agent's edits. */
export type ChatTurn = { id: string; userMsg: string; assistantMsg: string; processingError?: string };

/** How the panel talks to the backend of the example, and how it shows a reply. */
export type ChatPanelOptions<Turn extends ChatTurn> = {
  /** Optional context shown above the message input. */
  promptContext?: HTMLElement;
  /** Sends a message. `conversationId` is missing for the first message of a conversation. */
  send(userMsg: string, conversationId: string | undefined): Promise<Turn & { conversationId: string }>;
  listConversations(): Promise<ConversationSummary[]>;
  getConversation(id: string): Promise<{ id: string; turns: Turn[] }>;
  /**
   * Shows the reply of a turn in the feed. `isNew` is `false` for a turn loaded from history: what the reply carries
   * was handled when it arrived.
   */
  renderReply(turn: Turn, context: { feed: ChatFeed; conversationId: string; isNew: boolean }): void;
};

/**
 * The chat panel: a header with History and New chat, the feed, and the prompt. The example decides what goes to the
 * backend with a message, and what a reply shows.
 */
export function createChatPanel<Turn extends ChatTurn>(container: HTMLElement, options: ChatPanelOptions<Turn>): void {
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

  if (options.promptContext) {
    prompt.element.prepend(options.promptContext);
  }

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
      const turn = await options.send(userMsg, conversationId);

      conversationId = turn.conversationId;
      hideLoader();
      renderTurn(turn, true);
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
      const conversation = await options.getConversation(id);

      hideLoader();
      conversationId = conversation.id;

      for (const turn of conversation.turns) {
        feed.addUserMessage(turn.userMsg);
        renderTurn(turn, false);
      }
    } catch (error) {
      hideLoader();
      feed.addError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  // A reply renders the same whether it just arrived or comes from history.
  function renderTurn(turn: Turn, isNew: boolean): void {
    options.renderReply(turn, { feed, conversationId: conversationId!, isNew });

    if (turn.processingError) {
      feed.addError(turn.processingError);
    }
  }

  async function openHistory(): Promise<void> {
    history.element.hidden = false;
    historyButton.classList.add('is-on');
    history.showLoading();

    try {
      history.render((await options.listConversations()).reverse(), conversationId);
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
