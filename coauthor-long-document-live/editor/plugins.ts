import type { EditorConfig } from 'ckeditor5';
import { COLLABORATION_PLUGINS, STANDARD_CONTENT_PLUGINS } from 'ckeditor5-ai-samples-shared/editor/presets';

export const CONTENT_PLUGINS = STANDARD_CONTENT_PLUGINS;
export { COLLABORATION_PLUGINS };

export const CONTENT_CONFIG = {
  heading: {
    options: [
      { model: 'paragraph', title: 'Paragraph', class: 'ck-heading_paragraph' },
      { model: 'heading1', view: 'h1', title: 'Heading 1', class: 'ck-heading_heading1' },
      { model: 'heading2', view: 'h2', title: 'Heading 2', class: 'ck-heading_heading2' },
      { model: 'heading3', view: 'h3', title: 'Heading 3', class: 'ck-heading_heading3' },
      { model: 'heading4', view: 'h4', title: 'Heading 4', class: 'ck-heading_heading4' },
    ],
  },
  htmlSupport: { allow: [{ name: /^h[1-6]$/, attributes: { id: true } }] },
} satisfies EditorConfig;

export const SECTION_HEADING = { model: 'heading2', htmlAttributes: 'htmlH2Attributes' };
