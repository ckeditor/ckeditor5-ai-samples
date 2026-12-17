import 'ckeditor5/ckeditor5.css';
import 'ckeditor5-premium-features/ckeditor5-premium-features.css';
import 'ckeditor5-ai-samples-shared/frontend/workspace.css';
import './document.css';

import { ClassicEditor } from 'ckeditor5';
import { PresenceList } from 'ckeditor5-premium-features';
import {
  commentsEditorConfig,
  STANDARD_IMAGE_CONFIG,
  STANDARD_TABLE_CONFIG,
} from 'ckeditor5-ai-samples-shared/editor/presets';
import { showEditorErrors } from 'ckeditor5-ai-samples-shared/frontend/editor-errors';
import { addressFor, currentPerson } from 'ckeditor5-ai-samples-shared/frontend/people';
import { requestJson } from 'ckeditor5-ai-samples-shared/frontend/request';
import type { PageConfig } from '../../backend/src/server.js';
import { EDITOR_PLUGINS } from '../../editor/plugins.js';
import { initialData } from './initialdata.js';
import { showReviews } from './review-bar.js';

const { licenseKey, webSocketUrl, bundleVersion, documentId, users } = await requestJson<PageConfig>('/config');
const user = currentPerson(users);

const people = document.querySelector<HTMLSelectElement>('#people')!;
for (const person of users) {
  people.add(new Option(person.name, addressFor(person), false, person.id === user.id));
}
people.onchange = () => location.assign(people.value);
showReviews(user);

const onEditorError = showEditorErrors(document.querySelector<HTMLElement>('.editor-pane')!);

await ClassicEditor.create({
  attachTo: document.querySelector<HTMLElement>('#editor')!,
  licenseKey,
  plugins: [...EDITOR_PLUGINS, PresenceList],
  toolbar: [
    'undo', 'redo', '|', 'heading', '|', 'bold', 'italic', 'underline', 'strikethrough', '|',
    'link', 'insertTable', 'blockQuote', '|', 'bulletedList', 'numberedList', 'outdent', 'indent', '|',
    'comment', 'trackChanges',
  ],
  image: STANDARD_IMAGE_CONFIG,
  table: STANDARD_TABLE_CONFIG,
  cloudServices: { tokenUrl: `/token?user=${encodeURIComponent(user.id)}`, webSocketUrl, bundleVersion },
  collaboration: { channelId: documentId },
  presenceList: { container: document.querySelector<HTMLElement>('#presence-list')! },
  comments: commentsEditorConfig(),
  initialData,
}).catch(onEditorError);
