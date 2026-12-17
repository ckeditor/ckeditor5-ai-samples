import { CKEditorError } from 'ckeditor5';

export function showEditorErrors(pane: HTMLElement, { signal }: { signal?: AbortSignal } = {}): (error: unknown) => never {
  function show(text: string): void {
    const message = document.createElement('p');
    message.className = 'editor-error';
    message.textContent = text;
    pane.prepend(message);
  }

  window.addEventListener(
    'error',
    ({ error }) => {
      if (error instanceof CKEditorError && /license-key/.test(error.message.split(' ', 1)[0])) {
        show(`The editor is read-only because of the license key: ${error.message}. Check LICENSE_KEY in .env.`);
      }
    },
    { signal },
  );

  return error => {
    show(
      `The editor did not start: ${error instanceof Error ? error.message : String(error)}. ` +
        'Check the values in .env, and the output of npm start.',
    );

    throw error;
  };
}
