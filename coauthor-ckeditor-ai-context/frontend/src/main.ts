import 'ckeditor5/ckeditor5.css';
import 'ckeditor5-premium-features/ckeditor5-premium-features.css';
import 'ckeditor5-ai-samples-shared/frontend/workspace.css';
import './styles.css';

import type { ClassicEditor } from 'ckeditor5';
import { currentPerson } from 'ckeditor5-ai-samples-shared/frontend/people';
import { showPerson } from 'ckeditor5-ai-samples-shared/frontend/workspace';
import { getJob, getPageConfig, listenToJob, runJob, type Convention, type DocumentProgress, type JobState, type Step } from './api.js';
import { createDocumentEditor } from './document-editor.js';

type View = { name: 'automations' } | { name: 'document'; id: string };

const config = await getPageConfig();
const user = currentPerson(config.users);
const documents = [config.draft, ...config.sources];
const main = document.querySelector<HTMLElement>('#view')!;
const crumbs = document.querySelector<HTMLElement>('#crumbs')!;
const presence = document.querySelector<HTMLElement>('#presence')!;
let job: JobState = await getJob();
let editor: ClassicEditor | null = null;
let renderedView: string | null = null;
let renderId = 0;
const openSteps = new Set<string>();
const BADGES: Record<JobState['status'], string> = {
  idle: 'Scheduled',
  running: 'Running',
  done: 'Done',
  failed: 'Failed',
};
const SVG = 'http://www.w3.org/2000/svg';

showPerson(
  { me: document.querySelector<HTMLElement>('#me')!, badge: document.querySelector<HTMLElement>('#whoami')! },
  user,
  'Writes with Quick Actions and Review',
);

listenToJob(state => {
  job = state;

  if (currentView().name === 'automations') {
    renderView();
  }
});

window.addEventListener('hashchange', () => {
  renderChrome();
  renderView();
});

renderChrome();
renderView();

function currentView(): View {
  const hash = location.hash.slice(1);

  if (hash.startsWith('doc/')) {
    return { name: 'document', id: hash.slice(4) };
  }

  return { name: 'automations' };
}

function renderChrome(): void {
  const view = currentView();
  const item = view.name === 'document' ? documents.find(candidate => candidate.id === view.id) : undefined;
  const link = (target: { id: string; title: string }) => {
    const element = el('a', { href: `#doc/${target.id}` }, target.title);

    element.classList.toggle('is-active', target.id === item?.id);

    return element;
  };

  if (view.name === 'document') {
    crumbs.replaceChildren(
      el('span', {}, item?.id === config.draft.id ? 'Drafts' : 'Recent documents'),
      el('span', {}, '/'),
      el('b', {}, item?.title ?? 'Unknown document'),
    );
  } else {
    crumbs.replaceChildren(el('b', {}, 'Automations'));
  }

  document.querySelector('[data-view]')!.classList.toggle('is-active', view.name === 'automations');
  document.querySelector('#draft-nav')!.replaceChildren(link(config.draft));
  document.querySelector('#source-nav')!.replaceChildren(...config.sources.map(link));
}

function renderView(): void {
  render().catch(error => {
    console.error('Could not show the view:', error);
    main.prepend(el('p', { class: 'editor-error' }, `Could not show the view: ${error instanceof Error ? error.message : String(error)}`));
  });
}

async function render(): Promise<void> {
  const view = currentView();

  if (view.name === 'document') {
    if (renderedView !== view.id) {
      renderedView = view.id;
      await renderDocument(view.id, ++renderId);
    }

    return;
  }

  renderedView = null;
  renderId++;
  await destroyEditor();
  presence.replaceChildren();
  main.replaceChildren(automationsView());
}

function automationsView(): HTMLElement {
  const header = el(
    'div',
    { class: 'page-head' },
    el('h1', {}, 'House conventions'),
    el(
      'p',
      { class: 'muted' },
      'Runs every night. An agent reads the recent documents and their review comments with Coauthor, and writes the conventions of the company to the context library of CKEditor AI. Quick Actions and Review then follow them, for everyone.',
    ),
  );

  const run = el(
    'section',
    { class: 'job' },
    el(
      'div',
      { class: 'job__head' },
      el('div', {}, el('div', { class: 'job__title' }, 'Recent documents'), el('div', { class: 'muted small' }, jobStatusText())),
      el('span', { class: `badge badge_${job.status}` }, BADGES[job.status]),
    ),
    el(
      'table',
      { class: 'job__table' },
      el('thead', {}, el('tr', {}, el('th', {}, 'Document'), el('th', {}, agentLabel(config.agent.name)))),
      el(
        'tbody',
        {},
        ...config.sources.map(item =>
          el(
            'tr',
            {},
            el(
              'td',
              {},
              el('a', { href: `#doc/${item.id}`, class: 'doc-link' }, item.title),
              el('div', { class: 'muted small' }, item.owner),
            ),
            el('td', {}, agentCell(item.id)),
          ),
        ),
      ),
    ),
  );

  const actions = el(
    'div',
    { class: 'job__foot' },
    el(
      'span',
      { class: 'muted small' },
      'The agent reads each live document in its own Coauthor session. It has no tool that changes a document.',
    ),
  );

  if (job.status !== 'running') {
    const button = el('button', { class: 'btn btn_quiet', type: 'button' }, job.status === 'idle' ? 'Run now' : 'Run again');

    button.addEventListener('click', () => {
      runJob().catch(error => {
        actions.prepend(el('p', { class: 'editor-error' }, error instanceof Error ? error.message : String(error)));
      });
    });
    actions.append(button);
  }

  run.append(actions);

  return el('div', { class: 'page' }, header, run, conventionsView());
}

function jobStatusText(): string {
  const status = {
    idle: 'Waiting for the next run',
    running: 'Running',
    done: `Finished in ${duration((job.finishedAt ?? 0) - (job.startedAt ?? 0))}`,
    failed: `Failed: ${job.error ?? 'unknown error'}`,
  }[job.status];

  if (!job.startedAt) {
    return status;
  }

  return `Started ${time(job.startedAt)} · ${status}`;
}

function agentLabel(name: string): HTMLElement {
  return el('span', { class: 'agent' }, el('span', { class: 'avatar avatar_agent', 'aria-hidden': 'true' }, name.slice(0, 1)), name);
}

function agentCell(documentId: string): HTMLElement {
  const progress = job.documents[documentId];

  if (!progress) {
    return el('span', { class: 'state state_waiting' }, job.status === 'running' ? 'Waiting' : '—');
  }

  if (progress.status === 'working') {
    const reading = progress.steps.some(step => step.kind === 'read');

    return el('div', {}, el('span', { class: 'state state_working' }, reading ? 'Reading the document' : 'Opening the document'));
  }

  if (progress.status === 'error') {
    return el(
      'div',
      {},
      el('span', { class: 'state state_failed' }, 'Failed'),
      el('div', { class: 'summary' }, progress.summary),
      stepsOf(documentId, progress),
    );
  }

  return el(
    'div',
    {},
    el('span', { class: 'state state_ok' }, `${plural(progress.findings, 'convention')} found`),
    stepsOf(documentId, progress),
  );
}

function stepsOf(documentId: string, progress: DocumentProgress): HTMLElement | null {
  if (!progress.steps.length) {
    return null;
  }

  const took = progress.finishedAt ? ` · ${duration(progress.finishedAt - progress.startedAt)}` : '';
  const details = el('details', { class: 'coauthor-steps' });

  const summary = el(
    'summary',
    {},
    icon(['M4 2h5l3 3v9H4z', 'M9 2v3h3M6.5 8.5h3M6.5 11h3']),
    el('b', {}, 'Coauthor'),
    el('span', {}, `${plural(progress.steps.length, 'step')}${took}`),
    el('span', { class: 'coauthor-steps__chevron' }, icon(['M6 4l4 4-4 4'])),
  );

  details.open = openSteps.has(documentId);
  details.addEventListener('toggle', () => {
    if (details.open) {
      openSteps.add(documentId);
    } else {
      openSteps.delete(documentId);
    }
  });
  details.append(summary, el('ol', { class: 'steps' }, ...progress.steps.map(stepItem)));

  return details;
}

function stepItem(step: Step): HTMLElement {
  return el(
    'li',
    { class: `step step_${step.kind}`, title: step.call ?? '' },
    el('span', { class: 'step__text' }, step.text),
    step.tag ? el('span', { class: `step__tag step__tag_${step.tag.replace(/\s+/g, '-')}` }, step.tag) : null,
  );
}

function conventionsView(): HTMLElement {
  const written = job.conventions.length
    ? `${plural(job.conventions.length, 'prompt')}, written at ${time(job.writtenAt ?? 0)}`
    : 'Empty. Quick Actions and Review work without the conventions of the company.';

  return el(
    'section',
    { class: 'job' },
    el(
      'div',
      { class: 'job__head' },
      el(
        'div',
        {},
        el('div', { class: 'job__title' }, 'Context ', el('code', {}, config.contextId)),
        el('div', { class: 'muted small' }, written),
      ),
      el('a', { class: 'btn btn_quiet', href: `#doc/${config.draft.id}` }, `Open the draft: ${config.draft.title}`),
    ),
    el('ol', { class: 'conventions' }, ...job.conventions.map(conventionItem)),
  );
}

function conventionItem(convention: Convention): HTMLElement {
  return el(
    'li',
    {},
    el('div', { class: 'conventions__rule' }, convention.rule),
    ...convention.evidence.map(evidence => {
      const source = config.sources.find(candidate => candidate.id === evidence.documentId);

      return el(
        'div',
        { class: 'muted small' },
        el('a', { class: 'doc-link', href: `#doc/${evidence.documentId}` }, source?.title ?? evidence.documentId),
        `, ${evidence.from === 'comment' ? 'a comment' : 'the text'}: “${evidence.quote}”`,
      );
    }),
  );
}

async function renderDocument(id: string, render: number): Promise<void> {
  await destroyEditor();
  presence.replaceChildren();

  if (!documents.some(candidate => candidate.id === id)) {
    main.replaceChildren(el('div', { class: 'page' }, el('p', { class: 'muted' }, 'There is no such document.')));

    return;
  }

  const presenceElement = el('div', {});
  const editorElement = el('div', {});
  const sidebarElement = el('aside', { class: 'doc__sidebar' });
  const pane = el('section', { class: 'doc__page' }, editorElement);

  presence.replaceChildren(presenceElement);

  main.replaceChildren(el('div', { class: 'doc__body document' }, pane, sidebarElement));

  const created = await createDocumentEditor({ editorElement, sidebarElement, presenceElement, pane }, config, id, user);

  if (render !== renderId) {
    await created.destroy();

    return;
  }

  editor = created;
}

async function destroyEditor(): Promise<void> {
  if (!editor) {
    return;
  }

  const old = editor;

  editor = null;
  await old.destroy().catch(() => {});
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Record<string, string> = {},
  ...children: Array<Node | string | null>
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);

  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value);
  }

  element.append(...children.filter((child): child is Node | string => child !== null));

  return element;
}

function icon(paths: string[]): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');

  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');

  for (const d of paths) {
    const path = document.createElementNS(SVG, 'path');

    path.setAttribute('d', d);
    svg.append(path);
  }

  return svg;
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

function time(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function duration(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));

  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}
