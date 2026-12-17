import { CKEditorError } from 'ckeditor5';

/**
 * Shows a problem with the editor, such as a wrong value in `.env`, at the top of `pane` instead of only in the
 * console. Returns the handler for a failed `Editor.create()`:
 *
 * ```ts
 * const onEditorError = showEditorErrors(pane);
 * await ClassicEditor.create(config).catch(onEditorError);
 * ```
 *
 * A page that creates and destroys editors passes `signal`, and aborts it with the editor, so the listener goes too.
 */
export function showEditorErrors(pane: HTMLElement, { signal }: { signal?: AbortSignal } = {}): (error: unknown) => never {
  function show(text: string): void {
    const message = document.createElement('p');
    message.className = 'editor-error';
    message.textContent = text;
    pane.prepend(message);
  }

  // A license key that does not cover a feature of the editor does not stop the editor from starting. The editor turns
  // read-only and reports the error on its own, so the page shows it too.
  window.addEventListener('error', ({ error }) => {
    if (error instanceof CKEditorError && /license-key/.test(error.message.split(' ', 1)[0])) {
      show(`The editor is read-only because of the license key: ${error.message}. Check LICENSE_KEY in .env.`);
    }
  }, { signal });

  return error => {
    show(`The editor did not start: ${error instanceof Error ? error.message : String(error)}. ` +
      'Check the values in .env, and the output of npm start.');

    throw error;
  };
}
