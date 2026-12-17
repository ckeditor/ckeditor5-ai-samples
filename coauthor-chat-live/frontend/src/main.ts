import 'ckeditor5/ckeditor5.css';
import 'ckeditor5-premium-features/ckeditor5-premium-features.css';
import 'ckeditor5-ai-samples-shared/frontend/workspace.css';

import { Autoformat, Bold, ClassicEditor, Italic, List } from 'ckeditor5';
import { PresenceList } from 'ckeditor5-premium-features';
import { showEditorErrors } from 'ckeditor5-ai-samples-shared/frontend/editor-errors';
import { currentPerson, showPersonLinks } from 'ckeditor5-ai-samples-shared/frontend/people';
import { createRadioGroup } from 'ckeditor5-ai-samples-shared/frontend/radio-group';
import { showPerson } from 'ckeditor5-ai-samples-shared/frontend/workspace';
import { EDITOR_PLUGINS } from '../../editor/plugins.js';
import { getPageConfig, type EditMode } from './api.js';
import { LiveChat } from './chat.js';
import { initialData } from './initialdata.js';

const { licenseKey, webSocketUrl, bundleVersion, documentId, users } = await getPageConfig();

// The person on this page, from `?user=`. Open the page as someone else in a second window to work together.
const user = currentPerson(users);

showPerson(
  { me: document.querySelector<HTMLElement>('#me')!, badge: document.querySelector<HTMLElement>('#whoami')! },
  { name: user.name, role: 'People team' },
  'Edits with the assistant',
);
showPersonLinks(document.querySelector<HTMLElement>('#people')!, users, user);
document.title = `Remote work policy · ${user.name}`;

// Shows a problem with the editor, such as a wrong value in `.env`, above the editor.
const onEditorError = showEditorErrors(document.querySelector<HTMLElement>('.editor-pane')!);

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
}).catch(onEditorError);

// How the agent's edits reach the document. The chat reads the choice when a message is sent.
const mode = createRadioGroup<EditMode>(document.querySelector<HTMLElement>('#apply-mode')!, {
  name: 'apply-mode',
  legend: 'AI changes',
  value: 'suggest',
  options: [
    { value: 'suggest', label: 'Suggest', title: 'The agent\'s edits arrive as suggestions, which you accept or reject' },
    { value: 'direct', label: 'Edit', title: 'The agent\'s edits change the document directly' },
  ],
});

// The agent's edits reach the editor through real-time collaboration, so the chat does not need the editor.
new LiveChat(document.querySelector<HTMLElement>('#assistant')!, user, () => mode.value);
