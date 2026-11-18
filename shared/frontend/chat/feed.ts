export class ChatFeed {
  readonly element: HTMLElement;
  private disposers: Array<() => void> = [];

  constructor() {
    this.element = document.createElement('div');
    this.element.className = 'chat-feed';
    this.element.setAttribute('role', 'log');
    this.element.setAttribute('aria-live', 'polite');
  }

  addUserMessage(text: string): void {
    this.append(createMessage('user', text));
  }

  addAssistantMessage(text: string, attachment?: { element: HTMLElement; destroy(): void } | null): void {
    const item = createMessage('assistant', text);

    if (attachment) {
      const review = document.createElement('div');
      review.className = 'chat-message__review';
      review.append(attachment.element);

      item.classList.add('chat-message_with-review');
      item.append(review);
      this.disposers.push(() => attachment.destroy());
    }

    this.append(item);
  }

  addNotice(text: string): void {
    this.append(createMessage('notice', text));
  }

  addError(text: string): void {
    this.append(createMessage('error', text));
  }

  showLoader(label = 'Thinking'): () => void {
    const item = document.createElement('div');
    item.className = 'chat-message chat-message_assistant chat-loader';
    item.setAttribute('aria-label', label);
    item.innerHTML = `<span class="chat-loader__label"></span><span class="chat-loader__dots"><i></i><i></i><i></i></span>`;
    item.querySelector('.chat-loader__label')!.textContent = label;
    this.append(item);

    return () => item.remove();
  }

  clear(): void {
    for (const dispose of this.disposers.splice(0)) {
      dispose();
    }

    this.element.replaceChildren();
  }

  private append(item: HTMLElement): void {
    this.element.append(item);
    item.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }
}

function createMessage(role: 'user' | 'assistant' | 'notice' | 'error', text: string): HTMLElement {
  const item = document.createElement('div');
  item.className = `chat-message chat-message_${role}`;

  const body = document.createElement('div');
  body.className = 'chat-message__body';
  body.textContent = text;

  item.append(body);

  return item;
}
