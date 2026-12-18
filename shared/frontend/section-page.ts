import { ClassicEditor, Plugin, type EditorConfig, type PluginConstructor } from 'ckeditor5';
import { Comments, CommentsRepository, TrackChanges, Users } from 'ckeditor5-premium-features';
import { captureCollaborationData } from './collaboration-data.js';
import { showEditorErrors } from './editor-errors.js';
import { requestJson } from './request.js';

type Person = { id: string; name: string };
type PageConfig = { licenseKey: string; reportName: string; me: Person; users: Person[] };

type SectionSummary = {
  id: string;
  title: string;
  updatedAt: string;
  updatedBy: string;
};

type SectionDocument = SectionSummary & {
  html: string;
  commentThreads: Array<Record<string, any>>;
  suggestions: Array<Record<string, any>>;
};

type SectionCard = {
  id: string;
  element: HTMLElement;
  notice: HTMLElement;
  host: HTMLElement;
};

type OpenSection = SectionCard & {
  editor: ClassicEditor;
  updatedAt: string;
  pendingSave: ReturnType<typeof setTimeout> | null;
  saving: boolean;
};

const REFRESH_MILLISECONDS = 2000;
const SAVE_DELAY_MILLISECONDS = 600;
const COMMENT_EVENTS = [
  'addComment', 'updateComment', 'removeComment', 'resolveCommentThread', 'reopenCommentThread', 'removeCommentThread',
] as const;

export async function createSectionPage(
  { list, pane, person }: { list: HTMLElement; pane: HTMLElement; person: HTMLElement },
  editorConfig: EditorConfig,
): Promise<void> {
  const config = await requestJson<PageConfig>('/config');
  const onEditorError = showEditorErrors(pane);
  const stack = Object.assign(document.createElement('div'), { className: 'section-stack' });
  const open = new Map<string, OpenSection>();

  let busy = false;

  pane.append(stack);
  person.textContent = `${config.reportName} · You are ${config.me.name}`;

  function showNotice(section: SectionCard, text: string | null, kind: 'error' | 'updated' = 'updated'): void {
    section.notice.hidden = !text;
    section.notice.textContent = text ?? '';
    section.notice.className = `section-notice section-notice_${kind}`;
  }

  function renderList(sections: readonly SectionSummary[]): void {
    list.replaceChildren(...sections.map(section => {
      const button = Object.assign(document.createElement('button'), { type: 'button', className: 'section-list__item' });

      button.append(Object.assign(document.createElement('strong'), { textContent: section.title }));
      button.addEventListener('click', () => {
        open.get(section.id)?.element.scrollIntoView({ behavior: 'smooth', block: 'start' });
        history.replaceState(null, '', `#${section.id}`);
      });

      return button;
    }));
  }

  function createCard(section: SectionSummary): SectionCard {
    const element = Object.assign(document.createElement('article'), { className: 'section-card', id: `section-${section.id}` });
    const header = Object.assign(document.createElement('header'), { className: 'section-card__header' });
    const notice = Object.assign(document.createElement('p'), { className: 'section-notice', hidden: true });
    const host = document.createElement('div');

    header.append(Object.assign(document.createElement('h2'), { className: 'section-card__title', textContent: section.title }));
    element.append(header, notice, host);
    stack.append(element);

    return { id: section.id, element, notice, host };
  }

  async function save(section: OpenSection): Promise<void> {
    section.pendingSave = null;
    section.saving = true;

    try {
      const saved = await requestJson<SectionSummary>(`/sections/${section.id}`, {
        method: 'PUT',
        body: { html: section.editor.getData(), ...captureCollaborationData(section.editor) },
      });

      section.updatedAt = saved.updatedAt;
    } catch (error) {
      showNotice(section, `The section was not saved: ${error instanceof Error ? error.message : String(error)}`, 'error');
    } finally {
      section.saving = false;
    }
  }

  async function loadSection(card: SectionCard, message: string | null = null): Promise<void> {
    const previous = open.get(card.id);

    if (previous) {
      open.delete(card.id);
      await previous.editor.destroy();
    }

    const document_ = await requestJson<SectionDocument>(`/sections/${card.id}`);
    const element = document.createElement('div');

    card.host.replaceChildren(element);

    const editor = await ClassicEditor.create({
      ...editorConfig,
      attachTo: element,
      licenseKey: config.licenseKey,
      plugins: [...(editorConfig.plugins ?? []), sectionData(document_, config)],
      initialData: document_.html,
    }).catch(onEditorError);

    const section: OpenSection = {
      ...card, editor, updatedAt: document_.updatedAt, pendingSave: null, saving: false,
    };
    const scheduleSave = () => {
      if (section.pendingSave) clearTimeout(section.pendingSave);

      section.pendingSave = setTimeout(() => void save(section), SAVE_DELAY_MILLISECONDS);
    };

    editor.model.document.on('change:data', scheduleSave);

    for (const event of COMMENT_EVENTS) {
      editor.plugins.get(CommentsRepository).on(event, scheduleSave);
    }

    open.set(card.id, section);
    showNotice(section, message);
  }

  async function refresh(): Promise<void> {
    const { sections } = await requestJson<{ sections: SectionSummary[] }>('/sections');

    if (!open.size) {
      renderList(sections);
      await Promise.all(sections.map(section => loadSection(createCard(section))));
      open.get(location.hash.slice(1))?.element.scrollIntoView({ block: 'start' });

      return;
    }

    for (const current of sections) {
      const section = open.get(current.id);

      if (!section || section.pendingSave || section.saving) continue;

      if (current.updatedAt !== section.updatedAt) {
        const author = config.users.find(user => user.id === current.updatedBy)?.name ?? 'Someone else';

        await loadSection(section, `${author} changed this section. Review the suggestions below.`);
      }
    }
  }

  async function run(step: () => Promise<void>): Promise<void> {
    if (busy) return;

    busy = true;

    try {
      await step();
    } finally {
      busy = false;
    }
  }

  await run(refresh);
  setInterval(() => void run(refresh).catch(error => console.error(error)), REFRESH_MILLISECONDS);
}

function sectionData(section: SectionDocument, { users, me }: PageConfig): PluginConstructor {
  const date = (value: string | null | undefined) => value ? new Date(value) : null;

  return class SectionData extends Plugin {
    static get requires() {
      return [Users, Comments, TrackChanges] as const;
    }

    init(): void {
      const { plugins } = this.editor;

      for (const user of users) {
        plugins.get(Users).addUser(user);
      }

      plugins.get(Users).defineMe(me.id);

      for (const thread of section.commentThreads) {
        plugins.get(CommentsRepository).addCommentThread({
          threadId: thread.threadId,
          comments: thread.comments.map((comment: Record<string, any>) => ({
            ...comment, createdAt: new Date(comment.createdAt), attributes: comment.attributes ?? {},
          })),
          context: thread.context ?? null,
          resolvedAt: date(thread.resolvedAt),
          resolvedBy: thread.resolvedBy ?? null,
          unlinkedAt: date(thread.unlinkedAt),
          attributes: thread.attributes ?? {},
        });
      }

      for (const suggestion of section.suggestions) {
        plugins.get(TrackChanges).addSuggestion({
          id: suggestion.id,
          type: suggestion.type,
          authorId: suggestion.authorId,
          createdAt: new Date(suggestion.createdAt),
          data: suggestion.data ?? null,
          attributes: suggestion.attributes ?? {},
        });
      }
    }
  };
}
