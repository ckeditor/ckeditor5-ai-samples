import {
  ClipboardPipeline,
  DataFilter,
  DataSchema,
  Plugin,
  type ClipboardContentInsertionEvent,
  type ModelCanEditAtEvent,
  type ModelDeleteContentEvent,
  type ModelDocumentFragment,
  type ModelElement,
  type ModelRange,
} from 'ckeditor5';
import { SECTION_HEADING } from '../../editor/plugins.js';
import type { Section } from './api.js';

export type SectionAccessConfig = {
  sections: Section[];
  editableSectionIds: string[];
};

declare module '@ckeditor/ckeditor5-core' {
  interface EditorConfig {
    sectionAccess?: SectionAccessConfig;
  }
}

type BlockAccess = {
  editable: boolean;
  dimmed: boolean;
  label: string | null;
  owner: string | null;
};

const LOCKED_CLASS = 'section-locked';
const EDITABLE_CLASS = 'section-editable';
const LABEL_ATTRIBUTE = 'data-section-label';
const OWNER_ATTRIBUTE = 'data-section-owner';

/**
 * Convenience lock in the browser that restricts editing to the body blocks of the user's team sections (identified by
 * top-level `h2[id]`) and marks locked sections in the editing view. Section headings themselves are read-only and
 * cannot be created from the heading dropdown, autoformat, or paste. Not a security boundary.
 */
export class SectionAccess extends Plugin {
  static get pluginName() {
    return 'SectionAccess' as const;
  }

  private sections = new Map<string, Section>();
  private editableIds = new Set<string>();
  private cache: { version: number; blocks: BlockAccess[] } | null = null;

  init(): void {
    const editor = this.editor;
    const { model, config } = editor;
    const { sections = [], editableSectionIds = [] } = config.get('sectionAccess') ?? {};

    this.sections = new Map(sections.map(section => [section.id, section]));
    this.editableIds = new Set(editableSectionIds);

    this.registerSectionHeading();

    this.listenTo<ModelCanEditAtEvent>(model, 'canEditAt', (event, [selection]) => {
      if (selection && Array.from(selection.getRanges()).some(range => !this.canEditRange(range))) {
        event.return = false;
        event.stop();
      }
    }, { priority: 'high' });

    this.listenTo<ModelDeleteContentEvent>(model, 'deleteContent', (event, [selection]) => {
      if (Array.from(selection.getRanges()).some(range => !this.canEditRange(range))) {
        event.stop();

        // Backspace and Delete at the edge of a block widen a copy of the selection over the next block, and set it on
        // the document after the delete, also a refused one. The selection would then reach into a locked block, and
        // typing would do nothing until the person moves the caret. So put the selection back as it is now.
        const ranges = Array.from(model.document.selection.getRanges());
        const backward = model.document.selection.isBackward;

        model.enqueueChange({ isUndoable: false }, writer => writer.setSelection(ranges, { backward }));
      }
    }, { priority: 'high' });

    const headingCommand = editor.commands.get('heading');

    if (headingCommand) {
      this.listenTo(headingCommand, 'execute', (event, [options]: [{ value?: string }?]) => {
        if (options?.value === SECTION_HEADING.model) {
          event.stop();
        }
      }, { priority: 'high' });
    }

    if (editor.plugins.has(ClipboardPipeline)) {
      this.listenTo<ClipboardContentInsertionEvent>(
        editor.plugins.get(ClipboardPipeline),
        'contentInsertion',
        (_event, data) => {
          this.demoteSectionHeadings(data.content);
        },
        { priority: 'high' },
      );
    }

    this.listenTo(model.document, 'change:data', () => this.markSections(), { priority: 'lowest' });
  }

  /**
   * Registers the section heading model element (`heading2` <-> `h2`) and its GHS mapping when `heading2` is omitted
   * from `heading.options` so users cannot create new section headings via the toolbar dropdown or `## ` autoformat,
   * while keeping the exact same model schema as the Cloud Services bundle.
   */
  private registerSectionHeading(): void {
    const { model, conversion, plugins } = this.editor;

    if (model.schema.isRegistered(SECTION_HEADING.model)) {
      return;
    }

    model.schema.register(SECTION_HEADING.model, { inheritAllFrom: '$block' });
    conversion.elementToElement({ model: SECTION_HEADING.model, view: 'h2' });

    if (plugins.has(DataSchema) && plugins.has(DataFilter)) {
      plugins.get(DataSchema).registerBlockElement({ view: 'h2', model: SECTION_HEADING.model });
      plugins.get(DataFilter).allowElement('h2');
    }
  }

  /**
   * Demotes any pasted or dropped `h2` headings to `h3` (or `p` where `h3` is not allowed) and strips their GHS `id`
   * attributes so clipboard operations cannot introduce new section boundaries.
   */
  private demoteSectionHeadings(fragment: ModelDocumentFragment): void {
    const { model } = this.editor;

    model.change(writer => {
      const headings: ModelElement[] = [];

      for (const item of writer.createRangeIn(fragment).getItems()) {
        if (item.is('element', SECTION_HEADING.model)) {
          headings.push(item);
        }
      }

      for (const heading of headings) {
        const parent = heading.parent?.is('element') ? heading.parent : '$documentFragment';
        const replacement = model.schema.checkChild(parent, 'heading3') ? 'heading3' : 'paragraph';

        if (heading.hasAttribute(SECTION_HEADING.htmlAttributes)) {
          writer.removeAttribute(SECTION_HEADING.htmlAttributes, heading);
        }

        writer.rename(heading, replacement);
      }
    });
  }

  private canEditRange(range: ModelRange): boolean {
    const root = range.root;

    if (!root.is('rootElement') || root.rootName !== 'main') {
      return true;
    }

    const blocks = this.getBlocks();
    let first = range.start.path[0];
    let last = range.end.path[0];

    if (range.end.path.length === 1) {
      last--;
      if (range.isCollapsed) first = last;
    }

    const joinsTwoBlocks = last === first + 1 && range.start.path.length === 2 && range.start.isAtEnd;

    if (last > first && range.end.path.length === 2 && range.end.path[1] === 0 && !joinsTwoBlocks) {
      last--;
    }

    for (let index = first; index <= last; index++) {
      if (!blocks[index]?.editable) return false;
    }

    return first <= last;
  }

  private getBlocks(): BlockAccess[] {
    const document = this.editor.model.document;

    if (this.cache?.version === document.version) {
      return this.cache.blocks;
    }

    const blocks: BlockAccess[] = [];
    const seen = new Set<string>();
    let sectionEditable = false;
    let sectionOwner = 'read-only';

    for (const block of document.getRoot()!.getChildren()) {
      let isHeading = false;
      let label: string | null = null;
      let owner: string | null = null;

      // An `h2` in a list item is `<li><h2>` in the data, so it is not a top-level `h2` and starts no section.
      if (block.is('element', SECTION_HEADING.model) && !block.hasAttribute('listItemId')) {
        isHeading = true;
        const id = sectionId(block);
        const section = id !== undefined && !seen.has(id) ? this.sections.get(id) : undefined;

        if (id !== undefined) seen.add(id);
        sectionEditable = section !== undefined && this.editableIds.has(section.id);
        label = sectionEditable ? 'Your section · you can edit' : lockLabel(section);
        owner = section ? (section.readOnly ? 'read-only' : section.owner) : 'read-only';
        sectionOwner = owner;
      } else {
        // The title and the notes before the first section belong to nobody: the first block says so.
        if (blocks.length === 0) label = lockLabel(undefined);

        // Each block of a section carries the owner too, so the page can mark the whole section, not only its heading.
        owner = sectionOwner;
      }

      // Section headings themselves stay read-only so users cannot split, delete, or convert them and lock themselves out.
      blocks.push({ editable: sectionEditable && !isHeading, dimmed: !sectionEditable, label, owner });
    }

    this.cache = { version: document.version, blocks };

    return blocks;
  }

  private markSections(): void {
    const { model, editing } = this.editor;
    const blocks = this.getBlocks();

    editing.view.change(writer => {
      let index = 0;

      for (const block of model.document.getRoot()!.getChildren()) {
        const { dimmed, label, owner } = blocks[index++];
        const element = block.is('element') ? editing.mapper.toViewElement(block) : undefined;

        if (!element) continue;

        if (!element.hasClass(dimmed ? LOCKED_CLASS : EDITABLE_CLASS)) {
          writer.addClass(dimmed ? LOCKED_CLASS : EDITABLE_CLASS, element);
          writer.removeClass(dimmed ? EDITABLE_CLASS : LOCKED_CLASS, element);
        }

        if (label === null) {
          if (element.hasAttribute(LABEL_ATTRIBUTE)) writer.removeAttribute(LABEL_ATTRIBUTE, element);
        } else if (element.getAttribute(LABEL_ATTRIBUTE) !== label) {
          writer.setAttribute(LABEL_ATTRIBUTE, label, element);
        }

        if (owner === null) {
          if (element.hasAttribute(OWNER_ATTRIBUTE)) writer.removeAttribute(OWNER_ATTRIBUTE, element);
        } else if (element.getAttribute(OWNER_ATTRIBUTE) !== owner) {
          writer.setAttribute(OWNER_ATTRIBUTE, owner, element);
        }
      }
    });
  }
}

function sectionId(heading: ModelElement): string | undefined {
  const html = heading.getAttribute(SECTION_HEADING.htmlAttributes) as { attributes?: Record<string, unknown> } | undefined;
  const id = html?.attributes?.id;

  return typeof id === 'string' && id ? id : undefined;
}

function lockLabel(section: Section | undefined): string {
  if (!section) return 'Read only';
  if (section.readOnly) return section.owner === 'compliance' ? 'Read only · disclosure' : 'Read only';

  return `${section.owner[0].toUpperCase()}${section.owner.slice(1)} · read only`;
}
