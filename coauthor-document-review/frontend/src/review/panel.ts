import type { Editor } from 'ckeditor5';
import {
  DocumentCompare,
  ProposedChanges,
  ProposedChangesCollection,
  TrackChanges,
  Users,
  type ProposedChangesController,
  type ProposedChangeUpdatedEvent,
} from 'ckeditor5-premium-features';
import { captureCollaborationData } from 'ckeditor5-ai-samples-shared/frontend/collaboration-data';
import { takeSnapshot, type Snapshot } from 'ckeditor5-ai-samples-shared/frontend/editing-toolkit';
import { ReviewButton } from '../review-button.js';
import { SectionFocus } from '../section-focus.js';
import { runReview, type Finding, type PlannedCheck, type ReviewEvent, type Rule } from './api.js';

const AI_SOURCE = 'documentReview';

type Decision = 'open' | 'accepted' | 'rejected' | 'none';

// The proposed change of a finding, shown and decided in the Proposed Changes view of the Editing Toolkit.
type Proposal = { controller: ProposedChangesController; element: HTMLElement; destroy(): void };

type Row = {
  check: PlannedCheck;
  status: 'pending' | 'checking' | 'found' | 'not-checked';
  finding?: Finding;
  decision?: Decision;
  proposal?: Proposal;
};

const VERDICT_LABELS = { aligned: 'OK', deviation: 'Change needed', missing: 'Missing section' };
const DECISION_LABELS: Record<Decision, string> = { open: 'To decide', accepted: 'Accepted', rejected: 'Rejected', none: 'No change' };
const SEVERITY_STATES = { green: 'state_done', yellow: 'state_warning', red: 'state_failed' };

/**
 * Renders the review sidebar and streams findings from the backend. The proposed change of each finding is a view of
 * the Editing Toolkit (`ProposedChanges`): it shows the diff, previews the change in the document, and inserts it as a
 * tracked suggestion or rejects it. The panel adds a comment with the rule and its sources to each accepted suggestion.
 *
 * The document stays editable during the review: the toolkit keeps each proposed change in step with the current
 * document, and marks one as outdated when someone removes its content. It shows whatever checklist the backend serves,
 * so it has no text about one kind of document.
 */
export class ReviewPanel {
  private readonly container: HTMLElement;
  private readonly editor: Editor;
  private readonly checklist: { name: string; rules: Rule[] };
  private readonly button: ReviewButton;
  private readonly focus: SectionFocus;

  private rows: Row[] = [];
  private snapshot: Snapshot | null = null;
  private running = false;
  private active = false;
  private failed = false;
  private message: { text: string; isError: boolean } | null = null;
  private connection: AbortController | null = null;
  // The suggestions that already have their comment, or that were in the document before. A suggestion that the
  // toolkit inserts for a finding is one that is not in this set yet.
  private knownSuggestions = new Set<string>();
  private statusElement: HTMLElement | null = null;
  private rowsElement: HTMLElement | null = null;
  // The element of each row, with the state that it shows. A row is built again only when its state changes.
  private rowElements = new WeakMap<Row, { state: string; element: HTMLElement }>();

  constructor(container: HTMLElement, editor: Editor, checklist: { name: string; rules: Rule[] }) {
    this.container = container;
    this.editor = editor;
    this.checklist = checklist;
    this.button = editor.plugins.get(ReviewButton);
    this.focus = editor.plugins.get(SectionFocus);

    this.button.on('start', () => {
      this.start();
    });
    this.render();
  }

  private async start(): Promise<void> {
    if (this.active) {
      return;
    }

    try {
      this.snapshot = takeSnapshot(this.editor);
    } catch (error) {
      this.message = { text: error instanceof Error ? error.message : String(error), isError: true };
      this.render();

      return;
    }

    this.destroyProposals();
    this.knownSuggestions = new Set(this.editor.plugins.get(TrackChanges).getSuggestions().map(suggestion => suggestion.id));
    this.button.isEnabled = false;
    this.active = true;
    this.running = true;
    this.failed = false;
    this.rows = [];
    this.message = null;
    this.connection = new AbortController();
    this.render();

    try {
      await runReview(
        { snapshot: this.snapshot, collaborationData: captureCollaborationData(this.editor) },
        event => this.onEvent(event),
        this.connection.signal,
      );

      if (this.running) {
        this.end('The connection to the backend closed before the review ended.');
      }
    } catch (error) {
      if (this.running) {
        this.end(error instanceof Error ? error.message : String(error));
      }
    }
  }

  private onEvent(event: ReviewEvent): void {
    if (!this.running) {
      return;
    }

    if (event.type === 'started') {
      this.rows = event.checks.map(check => ({ check, status: 'pending' }));
    } else if (event.type === 'checking') {
      const row = this.rowOf(event.checkId);

      if (row?.status === 'pending') {
        row.status = 'checking';
      }
    } else if (event.type === 'finding') {
      const row = this.rowOf(event.finding.checkId);

      if (row) {
        this.addFinding(row, event.finding);
      }
    } else {
      this.end(event.error);
    }

    this.render();
  }

  private addFinding(row: Row, finding: Finding): void {
    const proposal = finding.change ? this.propose(row, finding) : null;

    row.status = 'found';
    row.finding = { ...finding, change: proposal ? finding.change : null };
    row.decision = proposal ? 'open' : 'none';
    row.proposal = proposal ?? undefined;
  }

  // The Proposed Changes view of one finding. It offers "suggest" and "reject": a change of the review always goes into
  // the document as a tracked suggestion.
  private propose(row: Row, finding: Finding): Proposal | null {
    const changes = this.editor.plugins.get(DocumentCompare)
      .computeChanges(this.snapshot!, finding.change!.html, { aiSource: AI_SOURCE });

    if (!changes.length) {
      return null;
    }

    const collection = new ProposedChangesCollection(changes);
    const proposedChanges = this.editor.plugins.get(ProposedChanges);
    const controller = proposedChanges.createController(collection, { hasPreview: true });
    const view = proposedChanges.createView({ availableActions: ['insertSuggestion'] });

    controller.attachView(view);
    collection.on<ProposedChangeUpdatedEvent>('changeUpdated', (_event, { change }) => {
      if (change.state === 'accepted') {
        this.commentNewSuggestions(finding);
      }

      this.onProposalUpdated(row, collection);
    });

    return {
      controller,
      element: view.element!,
      destroy() {
        controller.destroy();
        view.destroy();
      },
    };
  }

  // A finding is decided when none of its changes waits any more. It is accepted when the person suggested at least one.
  private onProposalUpdated(row: Row, collection: ProposedChangesCollection): void {
    const changes = collection.getChanges();

    if (row.decision !== 'open' || changes.some((_change, index) => collection.isActionable(index))) {
      return;
    }

    row.decision = changes.some(change => change.state === 'accepted') ? 'accepted' : 'rejected';
    this.finishIfDecided();
    this.render();
  }

  // Adds the rule and its sources to the suggestions that the toolkit has just inserted for the finding.
  private commentNewSuggestions(finding: Finding): void {
    const suggestions = this.editor.plugins.get(TrackChanges).getSuggestions()
      .filter(suggestion => suggestion.aiSource === AI_SOURCE && !this.knownSuggestions.has(suggestion.id));
    const thread = suggestions.find(suggestion => suggestion.head.commentThread)?.head.commentThread;

    thread?.addComment({
      content: commentOf(finding, this.checklist.name),
      authorId: this.editor.plugins.get(Users).me!.id,
      createdAt: new Date(),
      attributes: {},
      isFromAdapter: true,
    });

    for (const suggestion of suggestions) {
      this.knownSuggestions.add(suggestion.id);
    }
  }

  private destroyProposals(): void {
    for (const row of this.rows) {
      row.proposal?.destroy();
    }
  }

  private end(error?: string): void {
    this.running = false;
    this.connection = null;

    for (const row of this.rows) {
      if (row.status !== 'found') {
        row.status = 'not-checked';
      }
    }

    if (error) {
      this.failed = true;
      this.message = { text: `The review stopped early: ${error}`, isError: true };
    }

    this.finishIfDecided();
    this.render();
  }

  private cancel(): void {
    this.connection?.abort();

    for (const row of this.rows) {
      if (row.decision === 'open') {
        rejectRemaining(row.proposal!);
        row.decision = 'rejected';
      }
    }

    this.message = { text: 'The review was cancelled.', isError: false };
    this.end();
  }

  private finishIfDecided(): void {
    if (this.running || this.rows.some(row => row.decision === 'open')) {
      return;
    }

    this.active = false;
    this.focus.clear();
    this.button.isEnabled = true;
  }

  private acceptAll(): void {
    for (const row of this.rows.filter(candidate => candidate.decision === 'open')) {
      row.proposal!.controller.applyAllChanges(true);
    }
  }

  private rejectAll(): void {
    for (const row of this.rows.filter(candidate => candidate.decision === 'open')) {
      rejectRemaining(row.proposal!);
    }
  }

  private rowOf(checkId: string): Row | undefined {
    return this.rows.find(row => row.check.id === checkId);
  }

  private count(decision: Decision): number {
    return this.rows.filter(row => row.decision === decision).length;
  }

  private summary(): string {
    const notChecked = this.rows.filter(row => row.status === 'not-checked').length;
    const aligned = this.rows.filter(row => row.finding?.verdict === 'aligned').length;

    return `Review finished: ${this.count('accepted')} accepted, ${this.count('rejected')} rejected, ${aligned} OK`
      + (notChecked ? `, ${notChecked} not checked.` : '.');
  }

  private renderState(open: number): HTMLElement | null {
    if (this.running) {
      const found = this.rows.filter(row => row.status === 'found').length;

      return h('div', { class: 'state state_working' }, `Running the checks: ${found} of ${this.rows.length || '…'} done.`);
    }

    if (this.active) {
      return h('div', { class: 'state' }, `${open} ${open === 1 ? 'finding' : 'findings'} to decide.`);
    }

    // A review that failed has no summary: the message under the status says why it stopped.
    if (this.failed) {
      return null;
    }

    if (this.rows.length) {
      return h('div', { class: 'state state_done' }, this.summary());
    }

    return h('p', { class: 'review-note' }, `"Review document" runs the checks of "${this.checklist.name}" and proposes a `
      + 'change where a section fails one. Nothing changes in the document until you accept.');
  }

  private render(): void {
    const open = this.count('open');
    const status = this.renderState(open);

    const statusElement = h('div', { class: 'review-status' },
      status,
      this.message ? h('div', { class: this.message.isError ? 'msg msg_error' : 'msg msg_notice' }, this.message.text) : null,
      this.active ? h('div', { class: 'review-actions' },
        open ? h('button', { class: 'btn', type: 'button', onclick: () => this.acceptAll() }, 'Accept all remaining') : null,
        open ? h('button', { class: 'btn btn_quiet', type: 'button', onclick: () => this.rejectAll() }, 'Reject all remaining') : null,
        this.running ? h('button', { class: 'btn btn_quiet', type: 'button', onclick: () => this.cancel() }, 'Cancel review') : null,
      ) : null,
    );

    if (this.statusElement && this.rowsElement) {
      this.statusElement.replaceWith(statusElement);
    } else {
      this.rowsElement = h('div', { class: 'review-rows' });
      this.container.replaceChildren(
        h('div', { class: 'review-header' },
          h('span', { class: 'avatar avatar_agent' }, 'AI'),
          h('div', { class: 'review-header__name' },
            h('h2', {}, 'Review'),
            h('div', { class: 'review-header__scope' }, 'Proposes changes · you accept or reject each one'),
          ),
        ),
        statusElement,
        this.rowsElement,
      );
    }

    this.statusElement = statusElement;

    if (!this.rows.length) {
      this.rowsElement.replaceChildren(...this.checklist.rules.map(renderRule));

      return;
    }

    // Only the rows that changed are built again and put in place. The others, with the Proposed Changes view of their
    // finding, stay in the page as they are, so they do not flicker while the review runs, and the list keeps its scroll.
    this.rows.forEach((row, index) => {
      const element = this.rowElement(row);

      if (this.rowsElement!.children[index] !== element) {
        this.rowsElement!.insertBefore(element, this.rowsElement!.children[index] ?? null);
      }
    });

    while (this.rowsElement.children.length > this.rows.length) {
      this.rowsElement.lastElementChild!.remove();
    }
  }

  private rowElement(row: Row): HTMLElement {
    const state = `${row.status} ${row.decision ?? ''}`;
    const cached = this.rowElements.get(row);

    if (cached?.state === state) {
      return cached.element;
    }

    const element = this.renderRow(row);

    this.rowElements.set(row, { state, element });

    return element;
  }

  private renderRow(row: Row): HTMLElement {
    const { check, finding } = row;

    if (!finding) {
      const label = { pending: 'Pending', checking: 'Checking…', 'not-checked': 'Not checked', found: '' }[row.status];
      const checking = row.status === 'checking';

      return h('div', { class: checking ? 'review-row' : 'review-row review-row--idle' },
        h('div', { class: 'review-row__head' },
          h('span', { class: 'review-row__title' }, check.title),
          h('span', { class: checking ? 'state state_working' : 'state' }, label),
        ),
      );
    }

    const head = h('div', { class: 'review-row__head review-row__head--link' },
      h('span', { class: 'review-row__title' }, check.title),
      h('span', { class: 'review-row__status' },
        h('span', { class: `state ${SEVERITY_STATES[finding.severity]}` }, VERDICT_LABELS[finding.verdict]),
        finding.verdict === 'aligned' ? null : h('span', {
          class: row.decision === 'none' ? 'review-chip' : `review-chip review-chip--${row.decision}`,
        }, DECISION_LABELS[row.decision!]),
      ),
    );
    const hasBody = row.decision === 'open' || (row.decision === 'none' && finding.verdict !== 'aligned');
    const body = hasBody ? h('div', { class: 'review-row__body' },
      h('p', {}, finding.rationale),
      row.proposal?.element ?? null,
      h('p', { class: 'review-links' }, 'Source: ', ...sourcesOf(finding, this.checklist.name).flatMap((source, index) => [
        index ? ', ' : null,
        h('a', { href: source.url, target: '_blank', rel: 'noopener' }, source.title),
      ])),
      row.decision === 'open' ? null : h('p', { class: 'review-note' }, 'The review proposed no change for this finding.'),
    ) : null;

    head.addEventListener('click', () => this.focus.focus([check.heading ?? check.title, check.anchor]));

    return h('div', { class: 'review-row' }, head, body);
  }
}

function renderRule(rule: Rule): HTMLElement {
  return h('div', { class: 'review-row' },
    h('div', { class: 'review-row__head' }, h('span', { class: 'review-row__title' }, rule.title)),
  );
}

function sourcesOf(finding: Finding, checklistName: string): Array<{ title: string; url: string }> {
  return [
    { title: `${checklistName}: ${finding.title}`, url: `/rules#${encodeURIComponent(finding.checkId)}` },
    ...finding.sources.map(source => ({ title: source.title, url: source.url })),
  ];
}

function rejectRemaining({ controller }: Proposal): void {
  controller.collection.getChanges().forEach((_change, index) => {
    if (controller.collection.isActionable(index)) {
      controller.rejectChange(index);
    }
  });
}

function commentOf(finding: Finding, checklistName: string): string {
  const links = sourcesOf(finding, checklistName)
    .map(source => `<a href="${escapeHtml(new URL(source.url, location.href).href)}">${escapeHtml(source.title)}</a>`);

  return `<p>${escapeHtml(finding.rationale)}</p><p>Source: ${links.join(', ')}</p>`;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, character => `&#${character.charCodeAt(0)};`);
}

type Child = Node | string | null;

function h(tag: string, properties: Record<string, string | (() => void)>, ...children: Child[]): HTMLElement {
  const element = document.createElement(tag);

  for (const [name, value] of Object.entries(properties)) {
    if (typeof value === 'function') {
      element.addEventListener(name.slice(2), value);
    } else {
      element.setAttribute(name, value);
    }
  }

  element.append(...children.filter(child => child !== null));

  return element;
}
