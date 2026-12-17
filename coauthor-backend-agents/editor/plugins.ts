import { RTC_PLUGINS, STANDARD_CONTENT_PLUGINS } from 'ckeditor5-ai-samples-shared/editor/presets';

/**
 * The plugins of the editor in the browser and of the editor bundle in Cloud Services: the standard content of `shared/`,
 * with real-time collaboration, comments and suggestions. The same list on both sides means that an edit that Coauthor
 * accepts is one that the browser editor keeps.
 *
 * To change the list, give `BUNDLE_VERSION` in `bundle-version.ts` a new value, and run `npm run upload-bundle` again.
 */
export const EDITOR_PLUGINS = [...STANDARD_CONTENT_PLUGINS, ...RTC_PLUGINS];
