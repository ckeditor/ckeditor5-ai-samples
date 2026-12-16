import { ClassicEditor } from 'ckeditor5';
import { PresenceList } from 'ckeditor5-premium-features';
import { STANDARD_IMAGE_CONFIG, STANDARD_TABLE_CONFIG, commentsEditorConfig } from 'ckeditor5-ai-samples-shared/editor/presets';
import { showEditorErrors } from 'ckeditor5-ai-samples-shared/frontend/editor-errors';
import { EDITOR_PLUGINS } from '../../editor/plugins.js';
import type { PageConfig, User } from './api.js';

/**
 * The editor on one live policy, with the agents' suggestions in the sidebar. The suggestions reach it through
 * real-time collaboration, while the agents work or later. The person accepts or rejects each one.
 */
export async function createPolicyEditor(
  { editorElement, sidebarElement, presenceElement, pane }: {
    editorElement: HTMLElement;
    sidebarElement: HTMLElement;
    presenceElement: HTMLElement;
    pane: HTMLElement;
  },
  { licenseKey, webSocketUrl, bundleVersion }: PageConfig,
  documentId: string,
  user: User,
): Promise<ClassicEditor> {
  // Shows a problem with the editor, such as a wrong value in `.env`, above the editor. Its listener goes with the editor.
  const listeners = new AbortController();
  const onEditorError = showEditorErrors(pane, { signal: listeners.signal });

  const editor = await ClassicEditor.create({
    attachTo: editorElement,
    licenseKey,
    // The plugins of the editor bundle (`editor/plugins.ts`), so that the editor shows every markup that Coauthor accepts
    // from the agents. `PresenceList` shows who has the policy open: people and, while they work, the agents.
    plugins: [...EDITOR_PLUGINS, PresenceList],
    toolbar: [
      'undo', 'redo', '|', 'heading', '|', 'bold', 'italic', 'link', '|', 'bulletedList', 'numberedList', 'insertTable', '|',
      'comment', 'trackChanges',
    ],
    image: STANDARD_IMAGE_CONFIG,
    table: STANDARD_TABLE_CONFIG,
    // The editor connects to the live policy in Cloud Services. The backend signs the token of the person at `/token`.
    cloudServices: { tokenUrl: `/token?user=${encodeURIComponent(user.id)}`, webSocketUrl, bundleVersion },
    collaboration: { channelId: documentId },
    sidebar: { container: sidebarElement },
    presenceList: { container: presenceElement },
    comments: commentsEditorConfig(),
  }).catch(error => {
    listeners.abort();

    return onEditorError(error);
  });

  editor.on('destroy', () => listeners.abort());

  return editor;
}
