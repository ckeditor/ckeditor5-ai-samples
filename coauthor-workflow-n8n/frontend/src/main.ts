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
import { currentPerson, addressFor, type Person } from 'ckeditor5-ai-samples-shared/frontend/people';
import { requestJson } from 'ckeditor5-ai-samples-shared/frontend/request';
import { EDITOR_PLUGINS } from '../../editor/plugins.js';
import { initialData } from './initialdata.js';
import { showReviews } from './workflow-panel.js';

// Mirrors `PageConfig` in `backend/src/server.ts`.
type PageConfig = {
  licenseKey: string;
  webSocketUrl: string;
  bundleVersion: string;
  documentId: string;
  users: Person[];
};

const { licenseKey, webSocketUrl, bundleVersion, documentId, users } = await requestJson<PageConfig>('/config');

// The person on this page, from `?user=`.
const user = currentPerson(users);

const people = document.querySelector<HTMLSelectElement>('#people')!;
for (const person of users) {
  people.add(new Option(person.name, addressFor(person), false, person.id === user.id));
}
people.onchange = () => location.assign(people.value);
showReviews(user);

// Shows a problem with the editor, such as a wrong value in `.env`, above the editor.
const onEditorError = showEditorErrors(document.querySelector<HTMLElement>('.editor-pane')!);

// The page has no agent and no chat. The workflow edits the document in Cloud Services, and its suggestions reach this
// editor through real-time collaboration, like the edits of a colleague.
await ClassicEditor.create({
  attachTo: document.querySelector<HTMLElement>('#editor')!,
  licenseKey,
  // The same plugins as the editor bundle (`editor/plugins.ts`), so that the editor shows every markup that Coauthor
  // accepts from the workflow. `PresenceList` only changes the page, so the editor bundle does not need it.
  plugins: [...EDITOR_PLUGINS, PresenceList],
  toolbar: [
    'undo', 'redo', '|', 'heading', '|', 'bold', 'italic', 'underline', 'strikethrough', '|',
    'link', 'insertTable', 'blockQuote', '|', 'bulletedList', 'numberedList', 'outdent', 'indent', '|',
    'comment', 'trackChanges',
  ],
  image: STANDARD_IMAGE_CONFIG,
  table: STANDARD_TABLE_CONFIG,
  cloudServices: { tokenUrl: `/token?user=${user.id}`, webSocketUrl, bundleVersion },
  collaboration: { channelId: documentId },
  presenceList: { container: document.querySelector<HTMLElement>('#presence-list')! },
  comments: commentsEditorConfig(),
  // Used only when the document does not exist yet in Cloud Services.
  initialData,
}).catch(onEditorError);
