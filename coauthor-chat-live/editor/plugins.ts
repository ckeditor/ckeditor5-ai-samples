import {
  Alignment,
  Autoformat,
  BlockQuote,
  Bold,
  CloudServices,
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
import {
  Comments,
  DocumentCompare,
  RealTimeCollaborativeComments,
  RealTimeCollaborativeEditing,
  RealTimeCollaborativeTrackChanges,
  TrackChanges,
} from 'ckeditor5-premium-features';

/**
 * The plugins of the editor. The editor in the browser and the editor bundle in Cloud Services use the same list, so an
 * edit that Coauthor accepts is one that the browser editor shows.
 *
 * To change the list, change it here, give `BUNDLE_VERSION` in `bundle-version.ts` a new value, and run
 * `npm run upload-bundle` again.
 */
export const EDITOR_PLUGINS = [
  // The content.
  Essentials, Paragraph, Heading, Bold, Italic, Underline, Strikethrough, Subscript, Superscript, Code,
  FontFamily, FontSize, FontColor, FontBackgroundColor, Highlight, Alignment, Indent, IndentBlock,
  Link, List, ListProperties, TodoList, BlockQuote, CodeBlock, HorizontalLine, PageBreak, MediaEmbed,
  Table, TableProperties, TableCellProperties, TableCaption, TableColumnResize, TableToolbar,
  Image, ImageCaption, ImageStyle, ImageResize, ImageToolbar, LinkImage,
  GeneralHtmlSupport, Autoformat,
  // Real-time collaboration, comments and suggestions. Coauthor also needs `DocumentCompare` in the bundle.
  CloudServices, RealTimeCollaborativeEditing, Comments, RealTimeCollaborativeComments,
  TrackChanges, RealTimeCollaborativeTrackChanges, DocumentCompare,
];
