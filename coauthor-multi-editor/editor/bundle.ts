import { ClassicEditor } from 'ckeditor5';
import type { EditorId } from './editors.js';
import { EDITOR_PLUGINS } from './plugins.js';

declare const EDITOR_ID: EditorId;

class CKEditorCS extends ClassicEditor {}

CKEditorCS.builtinPlugins = EDITOR_PLUGINS[EDITOR_ID];

Object.assign(globalThis, { CKEditorCS });
