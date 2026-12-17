import { ClassicEditor } from 'ckeditor5';
import { EDITOR_PLUGINS } from './plugins.js';

class CKEditorCS extends ClassicEditor {}

CKEditorCS.builtinPlugins = EDITOR_PLUGINS;

Object.assign(globalThis, { CKEditorCS });
