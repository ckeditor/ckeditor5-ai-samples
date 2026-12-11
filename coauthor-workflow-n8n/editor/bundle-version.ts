/**
 * The version under which `npm run upload-bundle` uploads the editor bundle. The editor in the browser opens the document
 * with this version, and the workflow names it when it opens a Coauthor session while nobody has the document open.
 * Give it a new value whenever you change the plugins in `plugins.ts`. Then run `npm run upload-bundle` and
 * `npm run n8n` again.
 */
export const BUNDLE_VERSION = 'coauthor-workflow-n8n-1';
