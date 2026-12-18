import 'ckeditor5/ckeditor5.css';
import 'ckeditor5-premium-features/ckeditor5-premium-features.css';
import 'ckeditor5-ai-samples-shared/frontend/workspace.css';
import './styles.css';

import { ClassicEditor } from 'ckeditor5';
import {
  commentsEditorConfig,
  STANDARD_IMAGE_CONFIG,
  STANDARD_TABLE_CONFIG,
  STANDARD_TOOLBAR,
} from 'ckeditor5-ai-samples-shared/editor/presets';
import { showEditorErrors } from 'ckeditor5-ai-samples-shared/frontend/editor-errors';
import { EDITING_TOOLKIT_PLUGINS, editingToolkitConfig } from 'ckeditor5-ai-samples-shared/frontend/editing-toolkit';
import { createSingleUserPlugin } from 'ckeditor5-ai-samples-shared/frontend/users';
import { showPerson } from 'ckeditor5-ai-samples-shared/frontend/workspace';
import { COLLABORATION_PLUGINS, CONTENT_PLUGINS } from '../../editor/plugins.js';
import { getPageConfig } from './api.js';
import { CatalogChat } from './chat.js';
import { initialData } from './initialdata.js';

const ME = { id: 'user-1', name: 'Demo User' };

const { licenseKey } = await getPageConfig();

showPerson(
  { me: document.querySelector<HTMLElement>('#me')!, badge: document.querySelector<HTMLElement>('#whoami')! },
  { name: ME.name, role: 'Marketing' },
  'Edits with the assistant',
);

const onEditorError = showEditorErrors(document.querySelector<HTMLElement>('.editor-pane')!);

const editor = await ClassicEditor.create({
  attachTo: document.querySelector<HTMLElement>('#editor')!,
  licenseKey,
  plugins: [...CONTENT_PLUGINS, ...COLLABORATION_PLUGINS, ...EDITING_TOOLKIT_PLUGINS, createSingleUserPlugin(ME)],
  toolbar: STANDARD_TOOLBAR,
  image: STANDARD_IMAGE_CONFIG,
  table: STANDARD_TABLE_CONFIG,
  ...editingToolkitConfig('coauthor-custom-skill'),
  comments: commentsEditorConfig(),
  initialData,
}).catch(onEditorError);

new CatalogChat(document.querySelector<HTMLElement>('#assistant')!, editor);
