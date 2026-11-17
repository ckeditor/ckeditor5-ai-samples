import {
  Alignment,
  Autoformat,
  BlockQuote,
  Bold,
  Code,
  CodeBlock,
  Essentials,
  FontBackgroundColor,
  FontColor,
  FontFamily,
  FontSize,
  GeneralHtmlSupport,
  Heading,
  Highlight,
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
  MediaEmbed,
  PageBreak,
  Paragraph,
  Strikethrough,
  Subscript,
  Superscript,
  Table,
  TableCaption,
  TableCellProperties,
  TableColumnResize,
  TableProperties,
  TableToolbar,
  TodoList,
  Underline,
} from 'ckeditor5';
import { Comments, DocumentCompare, TrackChanges } from 'ckeditor5-premium-features';

/**
 * The plugins of the content. The editor in the browser and the editor bundle in Cloud Services use the same list, so an
 * edit that Coauthor accepts is one that the browser editor keeps.
 *
 * To change the list, change it here, give `BUNDLE_VERSION` in `bundle-version.ts` a new value, and run
 * `npm run upload-bundle` again.
 */
export const CONTENT_PLUGINS = [
  Essentials, Paragraph, Heading, Bold, Italic, Underline, Strikethrough, Subscript, Superscript, Code,
  FontFamily, FontSize, FontColor, FontBackgroundColor, Highlight, Alignment, Indent, IndentBlock,
  Link, List, ListProperties, TodoList, BlockQuote, CodeBlock, HorizontalLine, PageBreak, MediaEmbed,
  Table, TableProperties, TableCellProperties, TableCaption, TableColumnResize, TableToolbar,
  Image, ImageCaption, ImageStyle, ImageResize, ImageToolbar, LinkImage,
  GeneralHtmlSupport, Autoformat,
];

/**
 * The plugins of comments and suggestions. Coauthor also needs `DocumentCompare` in the bundle, and the browser uses it
 * to take the snapshot and to apply the agent's edits.
 */
export const COLLABORATION_PLUGINS = [Comments, TrackChanges, DocumentCompare];
