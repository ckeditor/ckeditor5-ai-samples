/**
 * The version under which `npm run upload-bundle` uploads the editor bundle. The editor in the browser opens the document
 * with this version, and Coauthor runs the same version for the sessions on that document.
 * Give it a new value whenever you change the plugins in `plugins.ts`, then run `npm run upload-bundle` again.
 */
export const BUNDLE_VERSION = 'coauthor-chat-live-1';
