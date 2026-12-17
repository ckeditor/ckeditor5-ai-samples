import { ClassicEditor } from 'ckeditor5';
import { PresenceList } from 'ckeditor5-premium-features';
import { STANDARD_IMAGE_CONFIG, STANDARD_TABLE_CONFIG, commentsEditorConfig } from 'ckeditor5-ai-samples-shared/editor/presets';
import { showEditorErrors } from 'ckeditor5-ai-samples-shared/frontend/editor-errors';
import { EDITOR_PLUGINS } from '../../editor/plugins.js';
import type { PageConfig, User } from './api.js';

export async function createPolicyEditor(
  {
    editorElement,
    sidebarElement,
    presenceElement,
    pane,
  }: {
    editorElement: HTMLElement;
    sidebarElement: HTMLElement;
    presenceElement: HTMLElement;
    pane: HTMLElement;
  },
  { licenseKey, webSocketUrl, bundleVersion }: PageConfig,
  documentId: string,
  user: User,
): Promise<ClassicEditor> {
  const listeners = new AbortController();
  const onEditorError = showEditorErrors(pane, { signal: listeners.signal });

  const editor = await ClassicEditor.create({
    attachTo: editorElement,
    licenseKey,
    plugins: [...EDITOR_PLUGINS, PresenceList],
    toolbar: [
      'undo',
      'redo',
      '|',
      'heading',
      '|',
      'bold',
      'italic',
      'link',
      '|',
      'bulletedList',
      'numberedList',
      'insertTable',
      '|',
      'comment',
      'trackChanges',
    ],
    image: STANDARD_IMAGE_CONFIG,
    table: STANDARD_TABLE_CONFIG,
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
