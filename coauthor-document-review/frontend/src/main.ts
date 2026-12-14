import 'ckeditor5/ckeditor5.css';
import 'ckeditor5-premium-features/ckeditor5-premium-features.css';

import { ClassicEditor, Link } from 'ckeditor5';
import { commentsEditorConfig, STANDARD_IMAGE_CONFIG, STANDARD_TABLE_CONFIG } from 'ckeditor5-ai-samples-shared/editor/presets';
import { showEditorErrors } from 'ckeditor5-ai-samples-shared/frontend/editor-errors';
import { EDITING_TOOLKIT_PLUGINS, editingToolkitConfig } from 'ckeditor5-ai-samples-shared/frontend/editing-toolkit';
import { createSingleUserPlugin } from 'ckeditor5-ai-samples-shared/frontend/users';
import { showPerson } from 'ckeditor5-ai-samples-shared/frontend/workspace';
import { COLLABORATION_PLUGINS, CONTENT_PLUGINS } from '../../editor/plugins.js';
import { initialData } from './initialdata.js';
import { getPageConfig } from './review/api.js';
import { ReviewPanel } from './review/panel.js';
import { ReviewButton } from './review-button.js';
import { SectionFocus } from './section-focus.js';

import 'ckeditor5-ai-samples-shared/frontend/workspace.css';
import './styles.css';

const ME = { id: 'user-1', name: 'Dana Reyes' };

const { licenseKey, checklistName, rules } = await getPageConfig();

showPerson(
  { me: document.querySelector<HTMLElement>('#me')!, badge: document.querySelector<HTMLElement>('#whoami')! },
  { name: ME.name, role: 'Legal counsel' },
  'Legal · decides on each finding',
);

// The sidebar lists the rules of the checklist that the backend serves.
document.querySelector<HTMLElement>('#checklist-name')!.textContent = checklistName;
document.querySelector<HTMLElement>('#rules')!.append(...rules.map(rule => Object.assign(document.createElement('a'), {
  href: `/rules#${encodeURIComponent(rule.id)}`,
  target: '_blank',
  rel: 'noopener',
  textContent: rule.title,
  title: rule.text,
})));

const onEditorError = showEditorErrors(document.querySelector<HTMLElement>('.editor-pane')!);

const editor = await ClassicEditor.create({
  attachTo: document.querySelector<HTMLElement>('#editor')!,
  licenseKey,
  plugins: [
    ...CONTENT_PLUGINS,
    ...COLLABORATION_PLUGINS,
    ...EDITING_TOOLKIT_PLUGINS,
    createSingleUserPlugin(ME),
    ReviewButton,
    SectionFocus,
  ],
  // The review and the track changes come first, so they never go under "⋮" on a narrow page: a dropdown in that group
  // opens to the side, where the scrolling page cuts it off.
  toolbar: [
    'documentReview', '|', 'trackChanges', 'comment', '|', 'undo', 'redo', '|', 'heading', '|',
    'bold', 'italic', 'underline', '|', 'link', 'insertTable', 'bulletedList', 'numberedList',
  ],
  image: STANDARD_IMAGE_CONFIG,
  table: STANDARD_TABLE_CONFIG,
  ...editingToolkitConfig('coauthor-document-review'),
  comments: commentsEditorConfig([Link]),
  initialData,
}).catch(onEditorError);

new ReviewPanel(document.querySelector<HTMLElement>('#review')!, editor, { name: checklistName, rules });
