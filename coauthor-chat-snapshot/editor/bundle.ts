// The editor bundle: the editor that Cloud Services runs to load the snapshot and check the agent's edits.
// `npm run upload-bundle` builds this file and uploads it.
import { ClassicEditor, CloudServices } from 'ckeditor5';
import {
  RealTimeCollaborativeComments,
  RealTimeCollaborativeEditing,
  RealTimeCollaborativeTrackChanges,
} from 'ckeditor5-premium-features';
import { COLLABORATION_PLUGINS, CONTENT_PLUGINS } from './plugins.js';

class CKEditorCS extends ClassicEditor {}

CKEditorCS.builtinPlugins = [
  ...CONTENT_PLUGINS,
  ...COLLABORATION_PLUGINS,
  CloudServices,
  RealTimeCollaborativeEditing,
  RealTimeCollaborativeComments,
  RealTimeCollaborativeTrackChanges,
];

Object.assign(globalThis, { CKEditorCS });
