import 'ckeditor5/ckeditor5.css';
import 'ckeditor5-premium-features/ckeditor5-premium-features.css';
import 'ckeditor5-ai-samples-shared/frontend/workspace.css';

import { ClassicEditor } from 'ckeditor5';
import { PresenceList } from 'ckeditor5-premium-features';
import {
  commentsEditorConfig,
  STANDARD_IMAGE_CONFIG,
  STANDARD_TABLE_CONFIG,
  STANDARD_TOOLBAR,
} from 'ckeditor5-ai-samples-shared/editor/presets';
import { EDITING_TOOLKIT_PLUGINS, editingToolkitConfig } from 'ckeditor5-ai-samples-shared/frontend/editing-toolkit';
import { showEditorErrors } from 'ckeditor5-ai-samples-shared/frontend/editor-errors';
import { currentPerson, showPersonLinks } from 'ckeditor5-ai-samples-shared/frontend/people';
import { showPerson } from 'ckeditor5-ai-samples-shared/frontend/workspace';
import { EDITOR_PLUGINS } from '../../editor/plugins.js';
import { getPageConfig } from './api.js';
import { ProposeChat } from './chat.js';
import { initialData } from './initialdata.js';

const { licenseKey, webSocketUrl, bundleVersion, documentId, users } = await getPageConfig();
const user = currentPerson(users);

showPerson(
  { me: document.querySelector<HTMLElement>('#me')!, badge: document.querySelector<HTMLElement>('#whoami')! },
  { name: user.name, role: 'People team' },
  'Reviews the assistant\'s changes',
);
showPersonLinks(document.querySelector<HTMLElement>('#people')!, users, user);
document.title = `Remote work policy · ${user.name}`;

const onEditorError = showEditorErrors(document.querySelector<HTMLElement>('.editor-pane')!);

const editor = await ClassicEditor.create({
  attachTo: document.querySelector<HTMLElement>('#editor')!,
  licenseKey,
  plugins: [
    ...EDITOR_PLUGINS,
    ...EDITING_TOOLKIT_PLUGINS,
    PresenceList,
  ],
  toolbar: STANDARD_TOOLBAR,
  image: STANDARD_IMAGE_CONFIG,
  table: STANDARD_TABLE_CONFIG,
  cloudServices: { tokenUrl: `/token?user=${user.id}`, webSocketUrl, bundleVersion },
  ...editingToolkitConfig(documentId),
  presenceList: { container: document.querySelector<HTMLElement>('#presence-list')! },
  comments: commentsEditorConfig(),
  initialData,
}).catch(onEditorError);

new ProposeChat(document.querySelector<HTMLElement>('#assistant')!, editor, user);
