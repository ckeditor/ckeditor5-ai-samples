// The type of a step is the same on the backend and on the page. The import is of a type only, so no backend code
// reaches the page.
import type { Step } from '../backend/steps.js';

export type { Step };

/** What a reply shows under its text, such as the Proposed changes UI of Compare. */
export type ReplyAttachment = { element: HTMLElement; destroy(): void };

/** What a reply puts in the feed, under the steps of its turn. */
export type AssistantFeed = {
  addReply(text: string, attachment?: ReplyAttachment | null): void;
  addNotice(text: string): void;
  addError(text: string): void;
};

export type ConversationSummary = { id: string; title: string };

/**
 * For a sample whose backend keeps the conversations of the person. The panel then has History and New chat in its
 * head. The sample keeps the ID of the current conversation, as it does for `send()`.
 */
export type AssistantHistory<Reply> = {
  /** The conversations of the person, oldest first. */
  list(): Promise<ConversationSummary[]>;
  /** The ID of the current conversation, to mark it in the list. */
  currentId?(): string | undefined;
  /** Makes the conversation the current one, and returns its turns, oldest first. */
  open(id: string): Promise<Array<{ userMsg: string; reply: Reply }>>;
  /** Starts a new conversation: the sample forgets the ID of the current one. */
  startNew(): void;
};

/** How the panel talks to the backend of the sample, and how it shows a reply. */
export type AssistantOptions<Reply> = {
  /** The name in the head of the panel, such as "Finn's assistant". */
  title: string;
  /** One line under the title that says what the assistant can do. */
  scope?: string;
  placeholder?: string;
  /** Optional context above the input, such as a preview of the editor selection. */
  promptContext?: HTMLElement;
  /** Sends a message to the backend of the sample. The sample keeps the ID of the conversation. */
  send(userMsg: string): Promise<Reply>;
  /**
   * Shows the reply in the feed. Return `'rejected'` when the agent's edits did not reach the document, so the turn
   * says "Rejected" and not "Done". `isNew` is `false` for a reply of a conversation that History opened: what the
   * reply carries was handled when it arrived.
   */
  showReply(reply: Reply, feed: AssistantFeed, context: { isNew: boolean }): 'done' | 'rejected' | void;
  /**
   * Calls `onStep` with each step of the person's turns while the agent works. Use `listenToSteps()` with the address
   * of the step stream of the backend. Without it, a turn shows only "Working" and then its result.
   */
  listenToSteps?(onStep: (step: Step) => void): void;
  /** History and New chat. Without it, the panel has one conversation, which a reload of the page ends. */
  history?: AssistantHistory<Reply>;
};

/**
 * The assistant panel next to the document. Each message shows a card with the steps of the agent, live, then the
 * reply. The sample decides what goes to the backend with a message, and what a reply shows.
 */
export function createAssistant<Reply>(container: HTMLElement, options: AssistantOptions<Reply>): void {
  container.innerHTML = `
    <div class="assistant">
      <div class="assistant__head">
        <span class="avatar avatar_agent">AI</span>
        <div class="assistant__name"><div class="assistant__title"></div><div class="assistant__scope"></div></div>
        <div class="assistant__actions"></div>
      </div>
      <div class="assistant__history" hidden><div class="section-label">Conversations</div><ul></ul></div>
      <div class="assistant__feed" role="log" aria-live="polite"></div>
      <form class="assistant__form">
        <textarea class="assistant__input" rows="2"></textarea>
        <button class="btn" type="submit">Ask</button>
      </form>
    </div>`;

  container.querySelector('.assistant__title')!.textContent = options.title;
  container.querySelector('.assistant__scope')!.textContent = options.scope ?? '';

  const feedElement = container.querySelector<HTMLElement>('.assistant__feed')!;
  const form = container.querySelector<HTMLFormElement>('.assistant__form')!;
  const input = container.querySelector<HTMLTextAreaElement>('.assistant__input')!;
  const button = form.querySelector<HTMLButtonElement>('button')!;

  if (options.promptContext) form.prepend(options.promptContext);

  input.placeholder = options.placeholder ?? 'Ask the assistant to change the document';

  // What to destroy when the feed is cleared: the attachments of the replies.
  const disposers: Array<() => void> = [];

  const feed: AssistantFeed = {
    addReply(text, attachment) {
      const element = message('assistant', text);

      if (attachment) {
        // The reply takes the width of the panel, and the attachment sits under its text.
        const review = document.createElement('div');

        review.className = 'msg__review';
        review.append(attachment.element);
        element.classList.add('msg_with-review');
        element.append(review);
        disposers.push(() => attachment.destroy());
      }

      append(element);
    },
    addNotice: text => append(message('notice', text)),
    addError: text => append(message('error', text)),
  };

  const history = options.history && createHistory(options.history);
  let currentRun: HTMLElement | null = null;

  options.listenToSteps?.(step => {
    if (currentRun) addStep(currentRun, step);
  });

  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();

    const userMsg = input.value.trim();

    if (!userMsg || button.disabled) return;

    input.value = '';
    history?.close();
    setBusy(true);
    append(message('user', userMsg));
    currentRun = append(run());

    try {
      const reply = await options.send(userMsg);

      finishRun(currentRun, options.showReply(reply, feed, { isNew: true }) ?? 'done');
    } catch (error) {
      finishRun(currentRun, 'failed');
      feed.addError(errorMessage(error));
    } finally {
      currentRun = null;
      setBusy(false);
      input.focus();
    }
  });

  function setBusy(busy: boolean): void {
    button.disabled = busy;
    history?.setBusy(busy);
  }

  function clearFeed(): void {
    for (const dispose of disposers.splice(0)) dispose();

    feedElement.replaceChildren();
  }

  // History and New chat in the head of the panel, and the list of conversations, which takes the place of the feed
  // while it is open.
  function createHistory({ list, currentId, open, startNew }: AssistantHistory<Reply>) {
    const panel = container.querySelector<HTMLElement>('.assistant__history')!;
    const items = panel.querySelector('ul')!;
    const historyButton = headButton('History');
    const newChatButton = headButton('New chat');

    container.querySelector('.assistant__actions')!.append(historyButton, newChatButton);

    historyButton.addEventListener('click', async () => {
      if (!panel.hidden) return close();

      panel.hidden = false;
      historyButton.classList.add('is-on');
      showText('Loading…');

      try {
        const conversations = (await list()).reverse();

        if (!conversations.length) return showText('No conversations yet.');

        items.replaceChildren(...conversations.map(({ id, title }) => {
          const item = document.createElement('li');
          const link = Object.assign(document.createElement('button'), { type: 'button', textContent: title, title });

          link.classList.toggle('is-active', id === currentId?.());
          link.addEventListener('click', () => openConversation(id));
          item.append(link);

          return item;
        }));
      } catch (error) {
        showText(errorMessage(error));
      }
    });

    newChatButton.addEventListener('click', () => {
      startNew();
      clearFeed();
      close();
    });

    async function openConversation(id: string): Promise<void> {
      close();
      clearFeed();
      setBusy(true);

      const loading = append(message('notice', 'Loading the conversation…'));

      try {
        const turns = await open(id);

        loading.remove();

        for (const { userMsg, reply } of turns) {
          append(message('user', userMsg));
          options.showReply(reply, feed, { isNew: false });
        }
      } catch (error) {
        loading.remove();
        feed.addError(errorMessage(error));
      } finally {
        setBusy(false);
      }
    }

    function showText(text: string): void {
      items.replaceChildren(Object.assign(document.createElement('li'), { className: 'assistant__history-note', textContent: text }));
    }

    function close(): void {
      panel.hidden = true;
      historyButton.classList.remove('is-on');
    }

    return {
      close,
      setBusy(busy: boolean): void {
        historyButton.disabled = busy;
        newChatButton.disabled = busy;
      },
    };
  }

  function append(element: HTMLElement): HTMLElement {
    feedElement.append(element);
    feedElement.scrollTop = feedElement.scrollHeight;

    return element;
  }
}

/**
 * Calls `onStep` with each step that the backend sends to `url`, the address of its step stream
 * (`createStepStream()` of `backend/steps.ts`).
 */
export function listenToSteps(url: string, onStep: (step: Step) => void): void {
  new EventSource(url).addEventListener('message', event => onStep(JSON.parse(event.data)));
}

function message(role: 'user' | 'assistant' | 'notice' | 'error', text: string): HTMLElement {
  const element = document.createElement('div');
  const body = document.createElement('div');

  element.className = `msg msg_${role}`;
  body.className = 'msg__text';
  body.textContent = text;
  element.append(body);

  return element;
}

function headButton(label: string): HTMLButtonElement {
  return Object.assign(document.createElement('button'), { type: 'button', className: 'btn btn_quiet', textContent: label });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// The card of one turn: a header with the state, and the steps of the agent below it.
function run(): HTMLElement {
  const element = document.createElement('div');

  element.className = 'run';
  element.innerHTML = '<div class="run__head"><span class="state state_working">Working</span></div><ol class="steps"></ol>';

  return element;
}

function addStep(runElement: HTMLElement, { kind, text, tag }: Step): void {
  const item = document.createElement('li');

  item.className = `step step_${kind}`;
  item.innerHTML = '<span class="step__text"></span>';
  item.querySelector('.step__text')!.textContent = text;

  if (tag) {
    const label = document.createElement('span');

    // The class names the tag, so a sample can give a tag of its own a colour: `.step__tag_not-your-section`.
    label.className = `step__tag step__tag_${tag.replace(/\s+/g, '-')}`;
    label.textContent = tag;
    item.append(label);
  }

  runElement.querySelector('.steps')!.append(item);
  runElement.parentElement!.scrollTop = runElement.parentElement!.scrollHeight;
}

function finishRun(runElement: HTMLElement, result: 'done' | 'rejected' | 'failed'): void {
  const state = runElement.querySelector('.state')!;
  const labels = { done: 'Done', rejected: 'Rejected', failed: 'Failed' };

  state.className = `state state_${result}`;
  state.textContent = labels[result];
}
