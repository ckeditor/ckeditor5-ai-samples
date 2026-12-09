import { HtmlSectionSplitter } from 'ckeditor5-ai-samples-shared/backend/html-sections';

export type Section = {
  id: string;
  title: string;
  owner: string;
  readOnly: boolean;
};

export type BoundaryCheck =
  | { ok: true; changedSectionIds: string[] }
  | { ok: false; reason: string; touchedSectionIds: string[] };

type SectionPart = { id: string | null; start: number; headingHtml: string; html: string };

/**
 * Verifies that agent edits in a Coauthor working copy stay within a team's assigned top-level `h2` sections.
 */
export class SectionBoundaryChecker {
  readonly all: readonly Section[];

  private readonly byId: Map<string, Section>;
  private readonly splitter = new HtmlSectionSplitter('h2');

  constructor(sections: readonly Section[]) {
    this.all = sections;
    this.byId = new Map(sections.map(section => [section.id, section]));
  }

  find(id: string): Section | undefined {
    return this.byId.get(id);
  }

  editableSectionIds(team: string): string[] {
    return this.all
      .filter(section => !section.readOnly && section.owner === team)
      .map(section => section.id);
  }

  check(baselineHtml: string, workingCopyHtml: string, editableIds: Iterable<string>): BoundaryCheck {
    const editable = new Set(editableIds);
    const before = this.splitParts(baselineHtml);
    const after = this.splitParts(workingCopyHtml);

    const headingsBefore = before.map(part => part.id);
    const headingsAfter = after.map(part => part.id);

    if (headingsBefore.length !== headingsAfter.length || headingsBefore.some((id, index) => id !== headingsAfter[index])) {
      const touched = [...new Set([...headingsBefore, ...headingsAfter])]
        .filter((id): id is string => id !== null && headingsBefore.indexOf(id) !== headingsAfter.indexOf(id));

      return { ok: false, reason: 'The agent added, removed or moved a section heading.', touchedSectionIds: touched };
    }

    const changedHeadings = before
      .filter((part, index) => normalize(part.headingHtml) !== normalize(after[index].headingHtml))
      .map(part => part.id ?? '(a section with no id)');

    if (changedHeadings.length) {
      return { ok: false, reason: 'The agent changed a section heading.', touchedSectionIds: changedHeadings };
    }

    const touched: string[] = [];
    const changed: string[] = [];

    before.forEach((part, index) => {
      const other = after[index];

      if (normalize(part.html) === normalize(other.html)) {
        return;
      }

      if (part.id !== null && editable.has(part.id)) {
        changed.push(part.id);
      } else {
        touched.push(part.id ?? (index === 0 ? '(before the first section)' : '(a section with no id)'));
      }
    });

    if (touched.length) {
      return { ok: false, reason: 'The agent changed a section that the team cannot change.', touchedSectionIds: touched };
    }

    return { ok: true, changedSectionIds: changed };
  }

  sectionOfBlock(html: string, blockId: string): string | null {
    const offset = html.indexOf(`data-id="${blockId}"`);

    if (offset === -1) {
      return null;
    }

    let id: string | null = null;

    for (const part of this.splitParts(html)) {
      if (part.start > offset) {
        break;
      }

      id = part.id;
    }

    return id;
  }

  shortTitle(idOrSection: string | Section): string {
    const section = typeof idOrSection === 'string' ? this.byId.get(idOrSection) : idOrSection;

    if (section) {
      return section.title.split('.')[0];
    }

    return typeof idOrSection === 'string' ? idOrSection : idOrSection.title.split('.')[0];
  }

  private splitParts(html: string): SectionPart[] {
    const seen = new Set<string>();

    return this.splitter.split(html).map(section => {
      const rawId = section.heading?.attr('id') ?? null;
      const id = rawId && !seen.has(rawId) ? rawId : null;

      if (rawId) {
        seen.add(rawId);
      }

      return {
        id,
        start: section.start,
        headingHtml: section.heading?.html ?? '',
        html: section.blocks.map(block => block.html).join(''),
      };
    });
  }
}

function normalize(html: string): string {
  return html.replace(/\sdata-id="[^"]*"/g, '');
}
