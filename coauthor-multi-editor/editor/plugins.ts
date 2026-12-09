import {
  Alignment,
  Autoformat,
  BlockQuote,
  Bold,
  Essentials,
  Heading,
  HorizontalLine,
  Image,
  ImageCaption,
  ImageResize,
  ImageStyle,
  ImageToolbar,
  Indent,
  IndentBlock,
  Italic,
  Link,
  LinkImage,
  List,
  ListProperties,
  Paragraph,
  Strikethrough,
  Table,
  TableCaption,
  TableCellProperties,
  TableColumnResize,
  TableProperties,
  TableToolbar,
  Underline,
  type PluginConstructor,
} from 'ckeditor5';
import { RTC_PLUGINS } from 'ckeditor5-ai-samples-shared/editor/presets';
import type { EditorId } from './editors.js';

/**
 * Plugins for each editor, shared by the browser editors and their Cloud Services bundles.
 */
export const EDITOR_PLUGINS: Record<EditorId, PluginConstructor[]> = {
  summary: [Essentials, Paragraph, Bold, Italic, Link, List, Autoformat, ...RTC_PLUGINS],
  report: [
    Essentials, Paragraph, Heading, Bold, Italic, Underline, Strikethrough, Alignment, Indent, IndentBlock,
    Link, List, ListProperties, BlockQuote, HorizontalLine,
    Table, TableProperties, TableCellProperties, TableCaption, TableColumnResize, TableToolbar,
    Image, ImageCaption, ImageStyle, ImageResize, ImageToolbar, LinkImage,
    Autoformat, ...RTC_PLUGINS,
  ],
  appendix: [
    Essentials, Paragraph, Heading, Bold, Italic, List,
    Table, TableCaption, TableColumnResize, TableToolbar,
    Autoformat, ...RTC_PLUGINS,
  ],
};
