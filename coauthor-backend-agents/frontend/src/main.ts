import 'ckeditor5/ckeditor5.css';
import 'ckeditor5-premium-features/ckeditor5-premium-features.css';
import 'ckeditor5-ai-samples-shared/frontend/workspace.css';
import './styles.css';

import type { ClassicEditor } from 'ckeditor5';
import { currentPerson } from 'ckeditor5-ai-samples-shared/frontend/people';
import { showPerson } from 'ckeditor5-ai-samples-shared/frontend/workspace';
import { getJob, getPageConfig, listenToJob, runJob, type AgentProgress, type JobState, type Step } from './api.js';
import { createPolicyEditor } from './policy-editor.js';

// The HR workspace of the example. Two views and the policies:
// - Automations: the run of the job, live, one row per policy and one column per agent.
// - Inbox: what waits for the person after the run.
// - A policy: the live document, with the agents' suggestions in the sidebar, where the person accepts or rejects them.

type View = { name: 'automations' | 'inbox' } | { name: 'document'; id: string };

const config = await getPageConfig();
// The person on this page, from `?user=`. Maria Novak when the address names nobody.
const user = currentPerson(config.users);
const main = document.querySelector<HTMLElement>('#view')!;
const crumbs = document.querySelector<HTMLElement>('#crumbs')!;
const presence = document.querySelector<HTMLElement>('#presence')!;
let job: JobState = await getJob();
let editor: ClassicEditor | null = null;
let renderedView: string | null = null;
// Counts the renders. A render that a newer one replaced while it waited for its editor destroys that editor.
let renderId = 0;
// The step lists that the person opened, by policy and agent, so they stay open when the view refreshes.
const openSteps = new Set<string>();
const BADGES: Record<JobState['status'], string> = {
  idle: 'Scheduled', preparing: 'Running', running: 'Running', done: 'Done', failed: 'Failed',
};
const SVG = 'http://www.w3.org/2000/svg';

// The person, at the bottom of the sidebar and at the top of the page.
showPerson(
  { me: document.querySelector<HTMLElement>('#me')!, badge: document.querySelector<HTMLElement>('#whoami')! },
  user,
  'Reviews the suggestions of the agents',
);

listenToJob(state => {
  job = state;
  renderChrome();

  // The policy view keeps its editor: the suggestions reach it through real-time collaboration.
  if (currentView().name !== 'document') {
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
  const hash = location.hash.slice(1) || 'automations';

  if (hash.startsWith('doc/')) {
    return { name: 'document', id: hash.slice(4) };
  }

  if (hash === 'inbox') {
    return { name: 'inbox' };
  }

  return { name: 'automations' };
}

// What waits for review in a policy: the suggestions that Coauthor made of the agents' changes, as many as the sidebar shows.
function pendingIn(documentId: string): number {
  return Object.values(job.documents[documentId] ?? {}).reduce((sum, progress) => sum + progress.suggestions, 0);
}

function renderChrome(): void {
  const view = currentView();

  showCrumbs(view);
  document.querySelectorAll<HTMLElement>('[data-view]').forEach(link => link.classList.toggle('is-active', link.dataset.view === view.name));
  document.querySelector('#doc-nav')!.replaceChildren(...config.documents.map(item => {
    const link = el('a', { href: `#doc/${item.id}` }, item.title);

    link.classList.toggle('is-active', view.name === 'document' && view.id === item.id);

    return link;
  }));
}

// Where the person is, in the top bar.
function showCrumbs(view: View): void {
  if (view.name === 'document') {
    const item = config.documents.find(candidate => candidate.id === view.id);

    crumbs.replaceChildren(el('span', {}, 'Policies'), el('span', {}, '/'), el('b', {}, item?.title ?? 'Unknown policy'));

    return;
  }

  crumbs.replaceChildren(el('b', {}, view.name === 'inbox' ? 'Inbox' : 'Automations'));
}

function renderView(): void {
  render().catch(error => {
    console.error('Could not show the view:', error);
    main.prepend(el('p', { class: 'editor-error' }, `Could not show the view: ${error instanceof Error ? error.message : String(error)}`));
  });
}

async function render(): Promise<void> {
  const view = currentView();
  const key = view.name === 'document' ? `doc/${view.id}` : view.name;

  if (view.name === 'document') {
    if (renderedView !== key) {
      renderedView = key;
      await renderDocument(view.id, ++renderId);
    }

    return;
  }

  renderedView = key;
  renderId++;
  await destroyEditor();
  presence.replaceChildren();

  if (view.name === 'inbox') {
    main.replaceChildren(inboxView());
  } else {
    main.replaceChildren(automationsView());
  }
}

// Automations

function automationsView(): HTMLElement {
  const header = el('div', { class: 'page-head' },
    el('div', {},
      el('h1', {}, 'Regulation update'),
      el('p', { class: 'muted' }, 'Runs when legal publishes a change notice. Agents update every affected policy on their own, and their changes wait as suggestions for review.'),
    ),
  );

  const run = el('section', { class: 'job' },
    el('div', { class: 'job__head' },
      el('div', {},
        el('div', { class: 'job__title' }, 'Remote Work Act 2026'),
        el('div', { class: 'muted small' }, jobStatusText()),
      ),
      el('span', { class: `badge badge_${job.status}` }, BADGES[job.status]),
    ),
    el('table', { class: 'job__table' },
      el('thead', {}, el('tr', {}, el('th', {}, 'Document'), ...config.agents.map(agent => el('th', {}, agentLabel(agent.name))))),
      el('tbody', {}, ...config.documents.map(item => el('tr', {},
        el('td', {}, el('a', { href: `#doc/${item.id}`, class: 'doc-link' }, item.title), el('div', { class: 'muted small' }, item.owner)),
        ...config.agents.map(agent => el('td', {}, agentCell(item.id, agent.id))),
      ))),
    ),
  );

  const actions = el('div', { class: 'job__foot' },
    el('span', { class: 'muted small' }, 'Each agent works in its own session on the live document, in suggest mode. Nothing changes until a person accepts.'),
  );

  if (!['preparing', 'running'].includes(job.status)) {
    const button = el('button', { class: 'btn btn_quiet', type: 'button' }, job.status === 'idle' ? 'Run now' : 'Run again');

    button.addEventListener('click', () => {
      runJob().catch(error => {
        actions.prepend(el('p', { class: 'editor-error' }, error instanceof Error ? error.message : String(error)));
      });
    });
    actions.append(button);
  }

  run.append(actions);

  return el('div', { class: 'page' }, header, run);
}

function jobStatusText(): string {
  const status = {
    idle: 'Waiting for the next change notice',
    preparing: 'Starting…',
    running: 'Running',
    done: `Finished in ${duration((job.finishedAt ?? 0) - (job.startedAt ?? 0))}`,
    failed: `Could not start: ${job.error ?? 'unknown error'}`,
  }[job.status];

  if (!job.startedAt) {
    return status;
  }

  return `Started ${new Date(job.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · ${status}`;
}

function agentLabel(name: string): HTMLElement {
  return el('span', { class: 'agent' }, el('span', { class: 'avatar avatar_agent', 'aria-hidden': 'true' }, name.slice(0, 1)), name);
}

function agentCell(documentId: string, agentId: string): HTMLElement {
  const progress = job.documents[documentId]?.[agentId];

  if (!progress) {
    const waiting = job.status === 'preparing' || job.status === 'running';

    return el('span', { class: 'state state_waiting' }, waiting ? 'Waiting' : '—');
  }

  if (progress.status === 'working') {
    return el('div', {}, el('span', { class: 'state state_working' }, workingText(progress)));
  }

  if (progress.status === 'error') {
    return el('div', {},
      el('span', { class: 'state state_failed' }, 'Failed'),
      el('div', { class: 'summary' }, progress.summary),
      stepsOf(documentId, agentId, progress),
    );
  }

  const result = progress.suggestions ?
    el('span', { class: 'state state_review' }, `${plural(progress.suggestions, 'suggestion')} to review`) :
    el('span', { class: 'state state_ok' }, 'No changes needed');

  return el('div', {}, result, el('div', { class: 'summary' }, progress.summary), stepsOf(documentId, agentId, progress));
}

// What a working agent does now: it edits once it made a suggestion, it reads once it read the document.
function workingText(progress: AgentProgress): string {
  if (progress.suggestions > 0) {
    return `Editing · ${plural(progress.suggestions, 'suggestion')}`;
  }

  if (progress.steps.some(step => step.kind === 'read')) {
    return 'Reading the document';
  }

  return 'Opening the document';
}

// What the agent did through Coauthor, step by step, with the timeline of the assistant panel of `shared/`. Folded by
// default; the open ones stay open when the view refreshes.
function stepsOf(documentId: string, agentId: string, progress: AgentProgress): HTMLElement | null {
  if (!progress.steps.length) {
    return null;
  }

  const key = `${documentId}:${agentId}`;
  const time = progress.finishedAt ? ` · ${duration(progress.finishedAt - progress.startedAt)}` : '';
  const details = el('details', { class: 'coauthor-steps' });

  // One header for the whole list: the agent worked through Coauthor. Then a timeline of what it did.
  const summary = el('summary', {},
    icon(['M4 2h5l3 3v9H4z', 'M9 2v3h3M6.5 8.5h3M6.5 11h3']),
    el('b', {}, 'Coauthor'),
    el('span', {}, `${plural(progress.steps.length, 'step')}${time}`),
    el('span', { class: 'coauthor-steps__chevron' }, icon(['M6 4l4 4-4 4'])),
  );

  details.open = openSteps.has(key);
  details.addEventListener('toggle', () => {
    if (details.open) {
      openSteps.add(key);
    } else {
      openSteps.delete(key);
    }
  });
  details.append(summary, el('ol', { class: 'steps' }, ...progress.steps.map(stepItem)));

  return details;
}

function stepItem(step: Step): HTMLElement {
  return el('li', { class: `step step_${step.kind}`, title: step.call ?? '' },
    el('span', { class: 'step__text' }, step.text),
    step.tag ? el('span', { class: `step__tag step__tag_${step.tag.replace(/\s+/g, '-')}` }, step.tag) : null,
  );
}

// Inbox

function inboxView(): HTMLElement {
  const items = job.status === 'done' ? config.documents.filter(item => pendingIn(item.id)) : [];

  if (!items.length) {
    return el('div', { class: 'page' }, el('div', { class: 'page-head' }, el('h1', {}, 'Inbox')), el('p', { class: 'muted' }, 'Nothing waits for you.'));
  }

  return el('div', { class: 'page' },
    el('div', { class: 'page-head' }, el('h1', {}, 'Inbox')),
    el('div', { class: 'inbox' }, ...items.map(item => {
      const authors = config.agents.filter(agent => job.documents[item.id][agent.id]?.suggestions).map(agent => agent.name);

      return el('a', { class: 'inbox__item', href: `#doc/${item.id}` },
        el('span', { class: 'inbox__dot' }),
        el('div', { class: 'inbox__text' },
          el('b', {}, item.title),
          el('div', { class: 'muted' }, `${plural(pendingIn(item.id), 'suggestion')} from ${authors.join(' and ')} wait for your review`),
        ),
        el('span', { class: 'muted small' }, 'Regulation update'),
        el('span', { class: 'btn' }, 'Review'),
      );
    })),
  );
}

// A policy

async function renderDocument(id: string, render: number): Promise<void> {
  await destroyEditor();
  presence.replaceChildren();

  const item = config.documents.find(candidate => candidate.id === id);

  if (!item) {
    main.replaceChildren(el('div', { class: 'page' }, el('p', { class: 'muted' }, 'There is no such policy.')));

    return;
  }

  // Who has the policy open, in the top bar. A new element for each policy, so the editor of the policy before draws
  // into nothing.
  const presenceElement = el('div', {});
  const editorElement = el('div', {});
  const sidebarElement = el('aside', { class: 'doc__sidebar' });
  const pane = el('section', { class: 'doc__page' }, editorElement);

  presence.replaceChildren(presenceElement);

  // The editor and the sidebar of its suggestions scroll together, so each suggestion stays next to its text.
  main.replaceChildren(el('div', { class: 'doc__body policy' }, pane, sidebarElement));

  const created = await createPolicyEditor({ editorElement, sidebarElement, presenceElement, pane }, config, id, user);

  // A newer render replaced this one while the editor started, for example when the person left the policy.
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

// Helpers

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

// A line icon of 16 by 16, drawn with the paths in `paths`.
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

function duration(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));

  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}
