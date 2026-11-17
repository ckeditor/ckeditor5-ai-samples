import 'ckeditor5/ckeditor5.css';
import 'ckeditor5-premium-features/ckeditor5-premium-features.css';

import { Autoformat, Bold, CKEditorError, ClassicEditor, Italic, List } from 'ckeditor5';
import { SourceEditingEnhanced } from 'ckeditor5-premium-features';
import { COLLABORATION_PLUGINS, CONTENT_PLUGINS } from '../../editor/plugins.js';
import { EDITING_TOOLKIT_PLUGINS, editingToolkitConfig } from './editing-toolkit.js';
import { getPageConfig } from './api.js';
import { createApplyModeSelector } from './apply-mode-selector.js';
import { createChat } from './chat/chat.js';
import { CommentsIntegration } from './comments.js';
import { UsersIntegration } from './users.js';
import { initialData } from './initialdata.js';

import './styles.css';

const { licenseKey } = await getPageConfig();

// A license key that does not cover a feature of the editor, such as the Editing Toolkit, does not stop the editor from
// starting. The editor turns read-only and reports the error on its own, so the page shows it too.
window.addEventListener('error', ({ error }) => {
  if (error instanceof CKEditorError && /license-key/.test(error.message.split(' ', 1)[0])) {
    showEditorError(`The editor is read-only because of the license key: ${error.message}. Check LICENSE_KEY in .env.`);
  }
});

const editor = await ClassicEditor.create({
  attachTo: document.querySelector<HTMLElement>('#editor')!,
  licenseKey,
  plugins: [
    // The same content and collaboration plugins as the editor bundle (`editor/plugins.ts`), so that the editor keeps
    // every markup that Coauthor accepts from the agent.
    ...CONTENT_PLUGINS,
    ...COLLABORATION_PLUGINS,
    ...EDITING_TOOLKIT_PLUGINS,
    // Track Changes needs the current user, and the comments of the example document.
    UsersIntegration, CommentsIntegration,
    SourceEditingEnhanced,
  ],
  toolbar: [
    'undo', 'redo', '|', 'heading', '|', 'bold', 'italic', 'underline', 'strikethrough', 'subscript', 'superscript', 'code', '|',
    'fontFamily', 'fontSize', 'fontColor', 'fontBackgroundColor', 'highlight', '|', 'alignment', 'outdent', 'indent', '|',
    'link', 'insertTable', 'mediaEmbed', 'blockQuote', 'codeBlock', 'horizontalLine', 'pageBreak', '|',
    'bulletedList', 'numberedList', 'todoList', '|',
    'comment', 'trackChanges', '|', 'sourceEditingEnhanced',
  ],
  image: {
    toolbar: ['imageStyle:inline', 'imageStyle:block', 'imageStyle:side', '|', 'toggleImageCaption', 'imageTextAlternative', 'linkImage'],
  },
  table: {
    contentToolbar: ['tableColumn', 'tableRow', 'mergeTableCells', 'tableProperties', 'tableCellProperties', 'toggleTableCaption'],
  },
  ...editingToolkitConfig('coauthor-chat-snapshot'),
  // The editor for comments.
  comments: { editorConfig: { extraPlugins: [Autoformat, Bold, Italic, List] } },
  // Lets you paste your own HTML into the document. The page has no real-time collaboration, which the option warns about.
  sourceEditingEnhanced: { allowCollaborationFeatures: true },
  initialData,
}).catch(error => {
  showEditorError(`The editor did not start: ${error instanceof Error ? error.message : String(error)}. ` +
    'Check the values in .env, and the output of npm start.');
  throw error;
});

const applyMode = createApplyModeSelector(document.querySelector<HTMLElement>('#apply-mode')!);

createChat(document.querySelector<HTMLElement>('#chat')!, editor, () => applyMode.value);

// Shows a problem with the editor, such as a wrong value in `.env`, above the editor instead of only in the console.
function showEditorError(text: string): void {
  const message = document.createElement('p');
  message.className = 'editor-error';
  message.textContent = text;
  document.querySelector('.editor-pane')!.prepend(message);
}
