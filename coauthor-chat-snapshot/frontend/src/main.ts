import 'ckeditor5/ckeditor5.css';
import 'ckeditor5-premium-features/ckeditor5-premium-features.css';
import 'ckeditor5-ai-samples-shared/frontend/workspace.css';

import { Autoformat, Bold, ClassicEditor, Italic, List } from 'ckeditor5';
import { SourceEditingEnhanced } from 'ckeditor5-premium-features';
import { showEditorErrors } from 'ckeditor5-ai-samples-shared/frontend/editor-errors';
import { EDITING_TOOLKIT_PLUGINS, editingToolkitConfig } from 'ckeditor5-ai-samples-shared/frontend/editing-toolkit';
import { createRadioGroup } from 'ckeditor5-ai-samples-shared/frontend/radio-group';
import { showPerson } from 'ckeditor5-ai-samples-shared/frontend/workspace';
import { COLLABORATION_PLUGINS, CONTENT_PLUGINS } from '../../editor/plugins.js';
import { getPageConfig, type ApplyMode } from './api.js';
import { SnapshotChat } from './chat.js';
import { CommentsIntegration } from './comments.js';
import { UsersIntegration } from './users.js';
import { initialData } from './initialdata.js';

const { licenseKey } = await getPageConfig();

showPerson(
  { me: document.querySelector<HTMLElement>('#me')!, badge: document.querySelector<HTMLElement>('#whoami')! },
  { name: 'Demo User', role: 'People team' },
  'Edits with the assistant',
);

const onEditorError = showEditorErrors(document.querySelector<HTMLElement>('.editor-pane')!);

const editor = await ClassicEditor.create({
  attachTo: document.querySelector<HTMLElement>('#editor')!,
  licenseKey,
  plugins: [
    ...CONTENT_PLUGINS,
    ...COLLABORATION_PLUGINS,
    ...EDITING_TOOLKIT_PLUGINS,
    UsersIntegration,
    CommentsIntegration,
    SourceEditingEnhanced,
  ],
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
    '|',
    'sourceEditingEnhanced',
  ],
  image: {
    toolbar: ['imageStyle:inline', 'imageStyle:block', 'imageStyle:side', '|', 'toggleImageCaption', 'imageTextAlternative', 'linkImage'],
  },
  table: {
    contentToolbar: ['tableColumn', 'tableRow', 'mergeTableCells', 'tableProperties', 'tableCellProperties', 'toggleTableCaption'],
  },
  ...editingToolkitConfig('coauthor-chat-snapshot'),
  comments: { editorConfig: { extraPlugins: [Autoformat, Bold, Italic, List] } },
  sourceEditingEnhanced: { allowCollaborationFeatures: true },
  initialData,
}).catch(onEditorError);

const applyMode = createRadioGroup<ApplyMode>(document.querySelector<HTMLElement>('#apply-mode')!, {
  name: 'apply-mode',
  legend: 'AI changes',
  value: 'propose',
  options: [
    { value: 'propose', label: 'Propose', title: 'Review the AI changes before they reach the document' },
    { value: 'apply', label: 'Apply', title: 'Apply the AI changes to the document at once' },
    { value: 'suggest', label: 'Suggest', title: 'Add the AI changes to the document at once, as suggestions' },
  ],
});

new SnapshotChat(document.querySelector<HTMLElement>('#assistant')!, editor, () => applyMode.value);
