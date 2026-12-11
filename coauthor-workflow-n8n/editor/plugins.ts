import { RTC_PLUGINS, STANDARD_CONTENT_PLUGINS } from 'ckeditor5-ai-samples-shared/editor/presets';

// The plugins that the editor in the browser and the editor bundle share.
export const EDITOR_PLUGINS = [...STANDARD_CONTENT_PLUGINS, ...RTC_PLUGINS];
