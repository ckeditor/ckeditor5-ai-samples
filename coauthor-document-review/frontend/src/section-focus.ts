import { Plugin, type ModelElement } from 'ckeditor5';

const MARKER = 'reviewFocus';
// The model name of the heading that starts a section: `h3` in the HTML, as in `backend/src/sections.ts`.
const SECTION_HEADING = 'heading2';

/**
 * Highlights and scrolls to the document section of a finding using a non-persisted editor marker.
 */
export class SectionFocus extends Plugin {
  static get pluginName() {
    return 'SectionFocus' as const;
  }

  init(): void {
    this.editor.conversion.for('editingDowncast').markerToHighlight({ model: MARKER, view: { classes: 'review-focus' } });
  }

  focus(headings: Array<string | null>): void {
    const { model, editing } = this.editor;
    const blocks = Array.from(model.document.getRoot()!.getChildren()) as ModelElement[];
    const isSectionHeading = (block: ModelElement) => block.name === SECTION_HEADING;
    const heading = headings.flatMap(text => blocks.filter(block => isSectionHeading(block) && textOf(block) === text))[0];

    this.clear();

    if (!heading) {
      return;
    }

    const next = blocks.slice(blocks.indexOf(heading) + 1).find(isSectionHeading);

    model.change(writer => {
      const end = next ? writer.createPositionBefore(next) : writer.createPositionAt(model.document.getRoot()!, 'end');

      writer.addMarker(MARKER, { range: writer.createRange(writer.createPositionBefore(heading), end), usingOperation: false });
    });

    const viewElement = editing.mapper.toViewElement(heading);

    if (viewElement) {
      editing.view.domConverter.mapViewToDom(viewElement)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  clear(): void {
    const { model } = this.editor;

    if (model.markers.has(MARKER)) {
      model.change(writer => writer.removeMarker(MARKER));
    }
  }
}

function textOf(block: ModelElement): string {
  return Array.from(block.getChildren(), child => child.is('$text') ? child.data : '').join('').trim();
}
