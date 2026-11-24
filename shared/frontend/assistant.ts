// The type of a step is the same on the backend and on the page. The import is of a type only, so no backend code
// reaches the page.
import type { Step } from '../backend/steps.js';

export type { Step };

/** What a reply puts in the feed, under the steps of its turn. */
export type AssistantFeed = {
  addReply(text: string): void;
  addNotice(text: string): void;
  addError(text: string): void;
};

/** How the panel talks to the backend of the sample, and how it shows a reply. */
export type AssistantOptions<Reply> = {
  /** The name in the head of the panel, such as "Finn's assistant". */
  title: string;
  /** One line under the title that says what the assistant can do. */
  scope?: string;
  placeholder?: string;
  /** Sends a message to the backend of the sample. The sample keeps the ID of the conversation. */
  send(userMsg: string): Promise<Reply>;
  /**
   * Shows the reply in the feed. Return `'rejected'` when the agent's edits did not reach the document, so the turn
   * says "Rejected" and not "Done".
   */
  showReply(reply: Reply, feed: AssistantFeed): 'done' | 'rejected' | void;
  /**
   * Calls `onStep` with each step of the person's turns while the agent works. Use `listenToSteps()` with the address
   * of the step stream of the backend. Without it, a turn shows only "Working" and then its result.
   */
  listenToSteps?(onStep: (step: Step) => void): void;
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
        <div><div class="assistant__title"></div><div class="assistant__scope"></div></div>
      </div>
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

  input.placeholder = options.placeholder ?? 'Ask the assistant to change the document';

  const feed: AssistantFeed = {
    addReply: text => append(message('assistant', text)),
    addNotice: text => append(message('notice', text)),
    addError: text => append(message('error', text)),
  };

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
    button.disabled = true;
    append(message('user', userMsg));
    currentRun = append(run());

    try {
      const reply = await options.send(userMsg);

      finishRun(currentRun, options.showReply(reply, feed) ?? 'done');
    } catch (error) {
      finishRun(currentRun, 'failed');
      feed.addError(error instanceof Error ? error.message : String(error));
    } finally {
      currentRun = null;
      button.disabled = false;
      input.focus();
    }
  });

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

  element.className = `msg msg_${role}`;
  element.textContent = text;

  return element;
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
