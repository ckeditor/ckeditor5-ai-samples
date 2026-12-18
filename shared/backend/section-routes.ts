import type { Express } from 'express';
import { z } from 'zod';
import { HttpError, parseBody } from './http.js';
import type { Person, Section, SectionStore } from './section-store.js';
import { collaborationDataSchema } from './collaboration-data.js';

export type SectionPageConfig = {
  licenseKey: string;
  reportName: string;
  me: Person;
  users: readonly Person[];
};

const editorDocumentSchema = z.object({ html: z.string(), ...collaborationDataSchema.shape });

export function addSectionRoutes(app: Express, store: SectionStore, config: SectionPageConfig): void {
  const describe = (section: Section) => ({
    id: section.id,
    title: section.title,
    updatedAt: section.updatedAt,
    updatedBy: section.updatedBy,
  });

  const find = (sectionId: string): Section => {
    const section = store.read(sectionId);

    if (!section) {
      throw new HttpError(404, `There is no section ${sectionId}.`);
    }

    return section;
  };

  app.get('/config', (_req, res) => {
    res.json(config);
  });

  app.get('/sections', (_req, res) => {
    res.json({ sections: store.list().map(describe) });
  });

  app.get('/sections/:id', (req, res) => {
    const section = find(req.params.id);

    res.json({ ...describe(section), html: section.html, commentThreads: section.commentThreads, suggestions: section.suggestions });
  });

  app.put('/sections/:id', (req, res) => {
    const section = find(req.params.id);

    res.json(describe(store.write(section.id, parseBody(editorDocumentSchema, req.body), config.me)));
  });
}
