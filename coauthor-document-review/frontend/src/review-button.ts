import { ButtonView, Plugin } from 'ckeditor5';

/**
 * Adds the "Review document" toolbar button and fires `start` when clicked.
 */
export class ReviewButton extends Plugin {
  static get pluginName() {
    return 'ReviewButton' as const;
  }

  init(): void {
    this.editor.ui.componentFactory.add('documentReview', locale => {
      const button = new ButtonView(locale);

      button.set({ label: 'Review document', withText: true, class: 'review-button' });
      button.bind('isEnabled').to(this, 'isEnabled');
      button.on('execute', () => this.fire('start'));

      return button;
    });
  }
}
