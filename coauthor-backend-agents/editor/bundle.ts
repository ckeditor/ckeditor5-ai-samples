// The editor bundle: the editor that Cloud Services runs for the live policies, and that Coauthor uses to check the
// agents' edits. `npm run upload-bundle` builds this file and uploads it. Coauthor also needs `DocumentCompare`, which
// `RTC_PLUGINS` of `shared/` holds.
import { ClassicEditor } from 'ckeditor5';
import { EDITOR_PLUGINS } from './plugins.js';

class CKEditorCS extends ClassicEditor {}

CKEditorCS.builtinPlugins = EDITOR_PLUGINS;

Object.assign(globalThis, { CKEditorCS });
