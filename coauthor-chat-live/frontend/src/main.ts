import 'ckeditor5/ckeditor5.css';
import 'ckeditor5-premium-features/ckeditor5-premium-features.css';

import { Autoformat, Bold, CKEditorError, ClassicEditor, Italic, List } from 'ckeditor5';
import { PresenceList } from 'ckeditor5-premium-features';
import { EDITOR_PLUGINS } from '../../editor/plugins.js';
import { getPageConfig } from './api.js';
import { createModeSelector } from './mode-selector.js';
import { createChat } from './chat/chat.js';
import { initialData } from './initialdata.js';

import './styles.css';

const { licenseKey, webSocketUrl, bundleVersion, documentId, users } = await getPageConfig();

// The person on this page, from `?user=`. Open the page as someone else in a second window to work together.
const user = users.find(({ id }) => id === new URLSearchParams(location.search).get('user')) ?? users[0];

document.querySelector('#user')!.append(
  `You are ${user.name}. Open as `,
  ...users.filter(other => other !== user).flatMap((other, index) => [
    index ? ' or ' : '',
    Object.assign(document.createElement('a'), { href: `?user=${other.id}`, target: '_blank', textContent: other.name }),
  ]),
);

// A license key that does not cover a feature of the editor does not stop the editor from starting. The editor turns
// read-only and reports the error on its own, so the page shows it too.
window.addEventListener('error', ({ error }) => {
  if (error instanceof CKEditorError && /license-key/.test(error.message.split(' ', 1)[0])) {
    showEditorError(`The editor is read-only because of the license key: ${error.message}. Check LICENSE_KEY in .env.`);
  }
});

await ClassicEditor.create({
  attachTo: document.querySelector<HTMLElement>('#editor')!,
  licenseKey,
  // The same plugins as the editor bundle (`editor/plugins.ts`), so that the editor shows every markup that Coauthor
  // accepts from the agent.
  plugins: [
    ...EDITOR_PLUGINS,
    // Shows who has the document open. It only changes the page, so the editor bundle does not need it.
    PresenceList,
  ],
  toolbar: [
    'undo', 'redo', '|', 'heading', '|', 'bold', 'italic', 'underline', 'strikethrough', 'subscript', 'superscript', 'code', '|',
    'fontFamily', 'fontSize', 'fontColor', 'fontBackgroundColor', 'highlight', '|', 'alignment', 'outdent', 'indent', '|',
    'link', 'insertTable', 'mediaEmbed', 'blockQuote', 'codeBlock', 'horizontalLine', 'pageBreak', '|',
    'bulletedList', 'numberedList', 'todoList', '|',
    'comment', 'trackChanges',
  ],
  image: {
    toolbar: ['imageStyle:inline', 'imageStyle:block', 'imageStyle:side', '|', 'toggleImageCaption', 'imageTextAlternative', 'linkImage'],
  },
  table: {
    contentToolbar: ['tableColumn', 'tableRow', 'mergeTableCells', 'tableProperties', 'tableCellProperties', 'toggleTableCaption'],
  },
  // The editor connects to the live document in Cloud Services. The backend signs the token of the person at `/token`.
  cloudServices: { tokenUrl: `/token?user=${user.id}`, webSocketUrl, bundleVersion },
  collaboration: { channelId: documentId },
  presenceList: { container: document.querySelector<HTMLElement>('#presence-list')! },
  // The editor for comments.
  comments: { editorConfig: { extraPlugins: [Autoformat, Bold, Italic, List] } },
  // Used only when the document does not exist yet in Cloud Services.
  initialData,
}).catch(error => {
  showEditorError(`The editor did not start: ${error instanceof Error ? error.message : String(error)}. ` +
    'Check the values in .env, and the output of npm start.');
  throw error;
});

const mode = createModeSelector(document.querySelector<HTMLElement>('#apply-mode')!);

// The agent's edits reach the editor through real-time collaboration, so the chat does not need the editor.
createChat(document.querySelector<HTMLElement>('#chat')!, user.id, () => mode.value);

// Shows a problem with the editor, such as a wrong value in `.env`, above the editor instead of only in the console.
function showEditorError(text: string): void {
  const message = document.createElement('p');
  message.className = 'editor-error';
  message.textContent = text;
  document.querySelector('.editor-pane')!.prepend(message);
}
