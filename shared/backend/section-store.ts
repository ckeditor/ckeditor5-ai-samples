import type { EditorDocument } from './uploaded-document.js';

export type Person = { id: string; name: string };

export type Section = EditorDocument & {
  id: string;
  title: string;
  updatedAt: string;
  updatedBy: string;
};

export class SectionStore {
  readonly #sections = new Map<string, Section>();
  readonly #now: () => Date;

  constructor(sections: readonly Section[], now: () => Date = () => new Date()) {
    this.#now = now;

    for (const section of sections) {
      this.#sections.set(section.id, section);
    }
  }

  list(): Section[] {
    return [...this.#sections.values()];
  }

  read(sectionId: string): Section | undefined {
    return this.#sections.get(sectionId);
  }

  write(sectionId: string, document: EditorDocument, person: Person): Section {
    const section = this.#sections.get(sectionId);

    if (!section) {
      throw new Error(`There is no section ${sectionId}.`);
    }

    const updated = { ...section, ...document, updatedAt: this.#now().toISOString(), updatedBy: person.id };

    this.#sections.set(sectionId, updated);

    return updated;
  }
}
