import { HtmlSectionSplitter } from 'ckeditor5-ai-samples-shared/backend/html-sections';

export type Section = {
  id: string | null;
  heading: string;
  blocks: string[];
  text: string;
};

export type DocumentSections = {
  preamble: string[];
  sections: Section[];
};

export type SectionChange = {
  html: string;
  before: string;
  after: string;
};

/**
 * Splits document HTML into sections, one for each `h3` heading with the blocks below it, and isolates the edits of
 * one section against a snapshot baseline. A section is the unit of the review: one check covers one section.
 */
export class SectionSplitter {
  private readonly splitter = new HtmlSectionSplitter('h3');

  split(html: string): DocumentSections {
    const [leading, ...rest] = this.splitter.split(html);

    return {
      preamble: leading.blocks.map(block => block.html),
      sections: rest.map(section => ({
        id: section.heading!.attr('data-id'),
        heading: section.heading!.text,
        blocks: section.blocks.map(block => block.html),
        text: section.blocks.slice(1).map(block => block.text).filter(Boolean).join('\n'),
      })),
    };
  }

  find(sections: Section[], headings: string[]): Section | undefined {
    return sections.find(section => headings.some(word => section.heading.toLowerCase().includes(word.toLowerCase())));
  }

  sectionChange(
    snapshot: DocumentSections,
    baseline: DocumentSections,
    working: DocumentSections,
    sectionId: string,
  ): SectionChange | null {
    const before = baseline.sections.find(section => section.id === sectionId);
    const after = working.sections.find(section => section.id === sectionId);

    if (!before || !after || before.blocks.join('') === after.blocks.join('')) {
      return null;
    }

    return {
      html: join(snapshot.preamble, snapshot.sections.map(section => section.id === sectionId ? after : section)),
      before: before.text,
      after: after.text,
    };
  }

  addedSection(snapshot: DocumentSections, working: DocumentSections, headings: string[]): SectionChange | null {
    const known = new Set(snapshot.sections.map(section => section.id));
    const added = working.sections.filter(section => section.id === null || !known.has(section.id));
    const section = this.find(added, headings) ?? (added.length === 1 ? added[0] : undefined);

    if (!section) {
      return null;
    }

    const previous = working.sections
      .slice(0, working.sections.indexOf(section))
      .reverse()
      .find(other => known.has(other.id));
    const sections = [...snapshot.sections];

    sections.splice(previous ? sections.findIndex(other => other.id === previous.id) + 1 : 0, 0, section);

    return {
      html: join(snapshot.preamble, sections),
      before: '',
      after: `${section.heading}\n${section.text}`,
    };
  }

  changedSections(baseline: DocumentSections, working: DocumentSections, ignore: Set<string | null>): string[] {
    const changed = baseline.sections
      .filter(section => !ignore.has(section.id))
      .filter(section => working.sections.find(other => other.id === section.id)?.blocks.join('') !== section.blocks.join(''))
      .map(section => section.heading);

    return baseline.preamble.join('') === working.preamble.join('') ? changed : ['(before the first section)', ...changed];
  }
}

function join(preamble: string[], sections: Section[]): string {
  return [...preamble, ...sections.flatMap(section => section.blocks)].join('');
}
