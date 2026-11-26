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
  type EditorConfig,
  type PluginConstructor,
} from 'ckeditor5';
import {
  Comments,
  DocumentCompare,
  RealTimeCollaborativeComments,
  RealTimeCollaborativeEditing,
  RealTimeCollaborativeTrackChanges,
  TrackChanges,
} from 'ckeditor5-premium-features';

export const STANDARD_CONTENT_PLUGINS: PluginConstructor[] = [
  Essentials, Paragraph, Heading, Bold, Italic, Underline, Strikethrough, Subscript, Superscript, Code,
  FontFamily, FontSize, FontColor, FontBackgroundColor, Highlight, Alignment, Indent, IndentBlock,
  Link, List, ListProperties, TodoList, BlockQuote, CodeBlock, HorizontalLine, PageBreak, MediaEmbed,
  Table, TableProperties, TableCellProperties, TableCaption, TableColumnResize, TableToolbar,
  Image, ImageCaption, ImageStyle, ImageResize, ImageToolbar, LinkImage,
  GeneralHtmlSupport, Autoformat,
];

export const COLLABORATION_PLUGINS: PluginConstructor[] = [
  Comments,
  TrackChanges,
  DocumentCompare,
];

export const RTC_PLUGINS: PluginConstructor[] = [
  CloudServices,
  RealTimeCollaborativeEditing,
  Comments,
  RealTimeCollaborativeComments,
  TrackChanges,
  RealTimeCollaborativeTrackChanges,
  DocumentCompare,
];

export const STANDARD_TOOLBAR = [
  'undo', 'redo', '|', 'heading', '|', 'bold', 'italic', 'underline', 'strikethrough', 'subscript', 'superscript', 'code', '|',
  'fontFamily', 'fontSize', 'fontColor', 'fontBackgroundColor', 'highlight', '|', 'alignment', 'outdent', 'indent', '|',
  'link', 'insertTable', 'mediaEmbed', 'blockQuote', 'codeBlock', 'horizontalLine', 'pageBreak', '|',
  'bulletedList', 'numberedList', 'todoList', '|',
  'comment', 'trackChanges',
];

export const STANDARD_IMAGE_CONFIG: EditorConfig['image'] = {
  toolbar: ['imageStyle:inline', 'imageStyle:block', 'imageStyle:side', '|', 'toggleImageCaption', 'imageTextAlternative', 'linkImage'],
};

export const STANDARD_TABLE_CONFIG: EditorConfig['table'] = {
  contentToolbar: ['tableColumn', 'tableRow', 'mergeTableCells', 'tableProperties', 'tableCellProperties', 'toggleTableCaption'],
};

export function commentsEditorConfig(extraPlugins: PluginConstructor[] = []): NonNullable<EditorConfig['comments']> {
  return {
    editorConfig: {
      extraPlugins: [Autoformat, Bold, Italic, List, ...extraPlugins],
    },
  };
}
