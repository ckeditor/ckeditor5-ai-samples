export type ConversationSummary = { id: string; title: string };

export class ChatHistory {
  readonly element: HTMLElement;
  private readonly list: HTMLElement;
  private readonly onSelect: (id: string) => void;

  constructor(onSelect: (id: string) => void) {
    this.onSelect = onSelect;
    this.element = document.createElement('div');
    this.element.className = 'chat-history';
    this.element.hidden = true;

    const heading = document.createElement('h3');
    heading.textContent = 'Conversations';

    this.list = document.createElement('ul');

    this.element.append(heading, this.list);
  }

  get isOpen(): boolean {
    return !this.element.hidden;
  }

  showLoading(): void {
    this.showText('Loading…');
  }

  showError(message: string): void {
    this.showText(message);
  }

  render(conversations: ConversationSummary[], activeId: string | undefined): void {
    if (!conversations.length) {
      this.showText('No conversations yet.');
      return;
    }

    this.list.replaceChildren(...conversations.map(({ id, title }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = title;
      button.title = title;
      button.classList.toggle('is-active', id === activeId);
      button.addEventListener('click', () => this.onSelect(id));

      const item = document.createElement('li');
      item.append(button);

      return item;
    }));
  }

  private showText(text: string): void {
    const item = document.createElement('li');
    item.className = 'chat-history__empty';
    item.textContent = text;
    this.list.replaceChildren(item);
  }
}
