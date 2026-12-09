/**
 * The three editors on the page, each with its own Cloud Services document and editor bundle.
 * Bump both `bundleVersion` and `documentId` after changing plugins in `plugins.ts`, then re-run `npm run upload-bundle`.
 */
export const EDITORS = [
  {
    id: 'summary',
    title: 'Summary',
    description: 'The executive summary of the quarterly business review: a few short paragraphs and a list of key points. '
      + 'Plain text with bold, italic, links and lists. No headings, tables or images.',
    documentId: 'coauthor-multi-editor-summary-demo',
    bundleVersion: 'coauthor-multi-editor-summary-1',
  },
  {
    id: 'report',
    title: 'Report',
    description: 'The full quarterly business review: sections with headings, text, tables and images.',
    documentId: 'coauthor-multi-editor-report-demo',
    bundleVersion: 'coauthor-multi-editor-report-1',
  },
  {
    id: 'appendix',
    title: 'Data appendix',
    description: 'The figures behind the report: data tables, each under a heading, with short notes. '
      + 'One heading level, tables and lists. No images.',
    documentId: 'coauthor-multi-editor-appendix-demo',
    bundleVersion: 'coauthor-multi-editor-appendix-1',
  },
] as const;

/**
 * The channel of the context that the editors share. It holds the list of the people on the page, and no document.
 */
export const CONTEXT_CHANNEL_ID = 'coauthor-multi-editor-demo';

export type EditorInfo = typeof EDITORS[number];
export type EditorId = EditorInfo['id'];

export const EDITOR_IDS = EDITORS.map(editor => editor.id) as [EditorId, ...EditorId[]];

/**
 * Schema-affecting configuration shared by each browser editor and its Cloud Services bundle.
 */
export const EDITOR_CONFIGS: Record<EditorId, Record<string, unknown>> = {
  summary: {},
  report: {},
  appendix: {
    heading: {
      options: [
        { model: 'paragraph', title: 'Paragraph', class: 'ck-heading_paragraph' },
        { model: 'heading2', view: 'h3', title: 'Heading', class: 'ck-heading_heading2' },
      ],
    },
  },
};
