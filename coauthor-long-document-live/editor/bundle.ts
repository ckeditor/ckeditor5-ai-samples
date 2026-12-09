import { ClassicEditor } from 'ckeditor5';
import { RTC_PLUGINS } from 'ckeditor5-ai-samples-shared/editor/presets';
import { CONTENT_CONFIG, CONTENT_PLUGINS } from './plugins.js';

class CKEditorCS extends ClassicEditor {}

CKEditorCS.builtinPlugins = [...CONTENT_PLUGINS, ...RTC_PLUGINS];
CKEditorCS.defaultConfig = CONTENT_CONFIG;

Object.assign(globalThis, { CKEditorCS });
