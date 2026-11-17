export class ChatFeed {
  readonly element: HTMLElement;

  constructor() {
    this.element = document.createElement('div');
    this.element.className = 'chat-feed';
    this.element.setAttribute('role', 'log');
    this.element.setAttribute('aria-live', 'polite');
  }

  addUserMessage(text: string): void {
    this.append(createMessage('user', text));
  }

  addAssistantMessage(text: string): void {
    this.append(createMessage('assistant', text));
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
