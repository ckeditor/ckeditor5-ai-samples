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

const user = currentPerson(users);

showPerson(
  { me: document.querySelector<HTMLElement>('#me')!, badge: document.querySelector<HTMLElement>('#whoami')! },
  { name: user.name, role: 'People team' },
  'Edits with the assistant',
);
showPersonLinks(document.querySelector<HTMLElement>('#people')!, users, user);
document.title = `Remote work policy · ${user.name}`;

const onEditorError = showEditorErrors(document.querySelector<HTMLElement>('.editor-pane')!);

await ClassicEditor.create({
  attachTo: document.querySelector<HTMLElement>('#editor')!,
  licenseKey,
  plugins: [...EDITOR_PLUGINS, PresenceList],
  toolbar: [
    'undo',
    'redo',
    '|',
    'heading',
    '|',
    'bold',
    'italic',
    'underline',
    'strikethrough',
    'subscript',
    'superscript',
    'code',
    '|',
    'fontFamily',
    'fontSize',
    'fontColor',
    'fontBackgroundColor',
    'highlight',
    '|',
    'alignment',
    'outdent',
    'indent',
    '|',
    'link',
    'insertTable',
    'mediaEmbed',
    'blockQuote',
    'codeBlock',
    'horizontalLine',
    'pageBreak',
    '|',
    'bulletedList',
    'numberedList',
    'todoList',
    '|',
    'comment',
    'trackChanges',
  ],
  image: {
    toolbar: ['imageStyle:inline', 'imageStyle:block', 'imageStyle:side', '|', 'toggleImageCaption', 'imageTextAlternative', 'linkImage'],
  },
  table: {
    contentToolbar: ['tableColumn', 'tableRow', 'mergeTableCells', 'tableProperties', 'tableCellProperties', 'toggleTableCaption'],
  },
  cloudServices: { tokenUrl: `/token?user=${user.id}`, webSocketUrl, bundleVersion },
  collaboration: { channelId: documentId },
  presenceList: { container: document.querySelector<HTMLElement>('#presence-list')! },
  comments: { editorConfig: { extraPlugins: [Autoformat, Bold, Italic, List] } },
  initialData,
}).catch(onEditorError);

const mode = createRadioGroup<EditMode>(document.querySelector<HTMLElement>('#apply-mode')!, {
  name: 'apply-mode',
  legend: 'AI changes',
  value: 'suggest',
  options: [
    { value: 'suggest', label: 'Suggest', title: "The agent's edits arrive as suggestions, which you accept or reject" },
    { value: 'direct', label: 'Edit', title: "The agent's edits change the document directly" },
  ],
});

new LiveChat(document.querySelector<HTMLElement>('#assistant')!, user, () => mode.value);
