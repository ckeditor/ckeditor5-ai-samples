import 'ckeditor5/ckeditor5.css';
import 'ckeditor5-premium-features/ckeditor5-premium-features.css';

import { Autoformat, Bold, Italic, List } from 'ckeditor5';
import { createSectionPage } from 'ckeditor5-ai-samples-shared/frontend/section-page';
import { COLLABORATION_PLUGINS, CONTENT_PLUGINS } from '../../editor/plugins.js';

import 'ckeditor5-ai-samples-shared/frontend/styles.css';
import 'ckeditor5-ai-samples-shared/frontend/sections.css';

await createSectionPage(
  {
    list: document.querySelector<HTMLElement>('#sections')!,
    pane: document.querySelector<HTMLElement>('.editor-pane')!,
    person: document.querySelector<HTMLElement>('#person')!,
  },
  {
    plugins: [...CONTENT_PLUGINS, ...COLLABORATION_PLUGINS],
    toolbar: [
      'undo', 'redo', '|', 'heading', '|', 'bold', 'italic', 'underline', 'strikethrough', '|',
      'fontSize', 'fontColor', 'highlight', '|', 'alignment', 'outdent', 'indent', '|',
      'link', 'insertTable', 'blockQuote', 'horizontalLine', '|', 'bulletedList', 'numberedList', 'todoList', '|',
      'comment', 'trackChanges',
    ],
    table: {
      contentToolbar: ['tableColumn', 'tableRow', 'mergeTableCells', 'tableProperties', 'tableCellProperties', 'toggleTableCaption'],
    },
    comments: { editorConfig: { extraPlugins: [Autoformat, Bold, Italic, List] } },
  },
);
