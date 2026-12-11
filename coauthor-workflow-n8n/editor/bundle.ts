// The editor bundle: the editor that Cloud Services runs for the live document, and that Coauthor uses to check and
// apply the edits of the workflow. `npm run upload-bundle` builds this file and uploads it.
import { ClassicEditor } from 'ckeditor5';
import { EDITOR_PLUGINS } from './plugins.js';

class CKEditorCS extends ClassicEditor {}

CKEditorCS.builtinPlugins = EDITOR_PLUGINS;

Object.assign(globalThis, { CKEditorCS });
