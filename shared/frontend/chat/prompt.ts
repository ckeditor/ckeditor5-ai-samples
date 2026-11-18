export class ChatPrompt {
  readonly element: HTMLFormElement;
  private readonly textarea: HTMLTextAreaElement;
  private readonly button: HTMLButtonElement;

  constructor(onSubmit: (text: string) => void) {
    this.element = document.createElement('form');
    this.element.className = 'chat-prompt';

    this.textarea = document.createElement('textarea');
    this.textarea.placeholder = 'Ask a question or request a change…';
    this.textarea.rows = 3;

    this.button = document.createElement('button');
    this.button.type = 'submit';
    this.button.textContent = 'Send';

    this.element.append(this.textarea, this.button);

    this.element.addEventListener('submit', event => {
      event.preventDefault();
      const text = this.textarea.value.trim();

      if (!text || this.button.disabled) {
        return;
      }

      this.textarea.value = '';
      onSubmit(text);
    });

    this.textarea.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        this.element.requestSubmit();
      }
    });
  }

  setBusy(busy: boolean): void {
    this.button.disabled = busy;
    this.textarea.disabled = busy;

    if (!busy) {
      this.textarea.focus();
    }
  }
}
