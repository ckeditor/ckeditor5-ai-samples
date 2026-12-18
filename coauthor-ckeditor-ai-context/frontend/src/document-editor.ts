import { ClassicEditor } from 'ckeditor5';
import { AIEditorIntegration, AIQuickActions, AIReviewMode, PresenceList } from 'ckeditor5-premium-features';
import { STANDARD_IMAGE_CONFIG, STANDARD_TABLE_CONFIG, commentsEditorConfig } from 'ckeditor5-ai-samples-shared/editor/presets';
import { showEditorErrors } from 'ckeditor5-ai-samples-shared/frontend/editor-errors';
import { EDITOR_PLUGINS } from '../../editor/plugins.js';
import type { PageConfig, User } from './api.js';

export async function createDocumentEditor(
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
  { licenseKey, webSocketUrl, bundleVersion, aiServiceUrl, contextId }: PageConfig,
  documentId: string,
  user: User,
): Promise<ClassicEditor> {
  const listeners = new AbortController();
  const onEditorError = showEditorErrors(pane, { signal: listeners.signal });

  const editor = await ClassicEditor.create({
    attachTo: editorElement,
    licenseKey,
    plugins: [...EDITOR_PLUGINS, PresenceList, AIQuickActions, AIReviewMode, AIEditorIntegration],
    toolbar: [
      'undo',
      'redo',
      '|',
      'aiQuickActions',
      'toggleAi',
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
    ai: {
      ...(aiServiceUrl ? { serviceUrl: aiServiceUrl } : {}),
      container: { type: 'overlay', side: 'right', visibleByDefault: false },
      defaultContext: [{ id: contextId, features: { quickActions: true, review: true } }],
      review: {
        extraCommands: [
          {
            id: 'house-conventions',
            label: 'House conventions',
            description: 'Check the document against the conventions of the company.',
            prompt:
              'Check the document against the house conventions in the context. Suggest a change for each place that breaks one of them. Change nothing else.',
          },
        ],
      },
    },
  }).catch(error => {
    listeners.abort();

    return onEditorError(error);
  });

  editor.on('destroy', () => listeners.abort());

  return editor;
}
