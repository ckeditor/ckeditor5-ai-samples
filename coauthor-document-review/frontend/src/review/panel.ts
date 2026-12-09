import type { Editor } from 'ckeditor5';
import { Users } from 'ckeditor5-premium-features';
import { captureCollaborationData } from 'ckeditor5-ai-samples-shared/frontend/collaboration-data';
import {
  applyAsSuggestions,
  describeCompareError,
  hasChanges,
  takeSnapshot,
  type Snapshot,
} from 'ckeditor5-ai-samples-shared/frontend/editing-toolkit';
import { ReviewButton } from '../review-button.js';
import { SectionFocus } from '../section-focus.js';
import { runReview, type Finding, type PlannedCheck, type ReviewEvent, type Rule } from './api.js';
import { diffWords } from './diff.js';

const READ_ONLY_LOCK = 'document-review';
const AI_SOURCE = 'documentReview';

type Decision = 'open' | 'accepted' | 'rejected' | 'none';

type Row = {
  check: PlannedCheck;
  status: 'pending' | 'checking' | 'found' | 'not-checked';
  finding?: Finding;
  decision?: Decision;
  error?: string;
};

const VERDICT_LABELS = { aligned: 'OK', deviation: 'Change needed', missing: 'Missing section' };
const DECISION_LABELS: Record<Decision, string> = { open: 'To decide', accepted: 'Accepted', rejected: 'Rejected', none: 'No change' };
const SEVERITY_STATES = { green: 'state_done', yellow: 'state_warning', red: 'state_failed' };

/**
 * Renders the review sidebar, streams findings from the backend, and applies accepted changes as tracked suggestions
 * with source comments. It shows whatever checklist the backend serves, so it has no text about one kind of document.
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

  constructor(container: HTMLElement, editor: Editor, checklist: { name: string; rules: Rule[] }) {
    this.container = container;
    this.editor = editor;
    this.checklist = checklist;
    this.button = editor.plugins.get(ReviewButton);
    this.focus = editor.plugins.get(SectionFocus);

    this.button.on('start', () => void this.start());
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

    this.editor.enableReadOnlyMode(READ_ONLY_LOCK);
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
    const change = finding.change && hasChanges(this.editor, this.snapshot!, finding.change.html, { aiSource: AI_SOURCE })
      ? finding.change
      : null;

    row.status = 'found';
    row.finding = { ...finding, change };
    row.decision = change ? 'open' : 'none';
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
        row.decision = 'rejected';
      }
    }

    this.message = { text: 'The review was cancelled.', isError: false };
    this.end();
  }

  private decide(row: Row, accept: boolean): void {
    if (row.decision !== 'open') {
      return;
    }

    if (accept) {
      try {
        this.applyFinding(row.finding!);
      } catch (error) {
        console.error(error);
        row.error = describeCompareError(error);
        this.render();

        return;
      }
    }

    row.decision = accept ? 'accepted' : 'rejected';
    delete row.error;
    this.finishIfDecided();
    this.render();
  }

  private applyFinding(finding: Finding): void {
    this.editor.disableReadOnlyMode(READ_ONLY_LOCK);

    try {
      const [suggestion] = applyAsSuggestions(this.editor, this.snapshot!, finding.change!.html, { aiSource: AI_SOURCE });

      suggestion?.head.commentThread?.addComment({
        content: commentOf(finding, this.checklist.name),
        authorId: this.editor.plugins.get(Users).me!.id,
        createdAt: new Date(),
        attributes: {},
        isFromAdapter: true,
      });
    } finally {
      this.editor.enableReadOnlyMode(READ_ONLY_LOCK);
    }
  }

  private finishIfDecided(): void {
    if (this.running || this.rows.some(row => row.decision === 'open')) {
      return;
    }

    this.active = false;
    this.focus.clear();
    this.editor.disableReadOnlyMode(READ_ONLY_LOCK);
    this.button.isEnabled = true;
  }

  private acceptAll(): void {
    for (const row of this.rows.filter(candidate => candidate.decision === 'open')) {
      this.decide(row, true);
    }
  }

  private rejectAll(): void {
    for (const row of this.rows.filter(candidate => candidate.decision === 'open')) {
      this.decide(row, false);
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

  private render(): void {
    const open = this.count('open');
    const found = this.rows.filter(row => row.status === 'found').length;
    const status = this.running
      ? h('div', { class: 'state state_working' }, `Running the checks: ${found} of ${this.rows.length || '…'} done.`)
      : this.active ? h('div', { class: 'state' }, `${open} ${open === 1 ? 'finding' : 'findings'} to decide.`)
      // A review that failed has no summary: the message under the status says why it stopped.
      : this.failed ? null
      : this.rows.length ? h('div', { class: 'state state_done' }, this.summary())
      : h('p', { class: 'review-note' }, `"Review document" runs the checks of "${this.checklist.name}" and proposes a `
        + 'change where a section fails one. Nothing changes in the document until you accept.');

    this.container.replaceChildren(
      h('div', { class: 'review-header' },
        h('span', { class: 'avatar avatar_agent' }, 'AI'),
        h('div', { class: 'review-header__name' },
          h('h2', {}, 'Review'),
          h('div', { class: 'review-header__scope' }, 'Proposes changes · you accept or reject each one'),
        ),
      ),
      h('div', { class: 'review-status' },
        status,
        this.message ? h('div', { class: this.message.isError ? 'msg msg_error' : 'msg msg_notice' }, this.message.text) : null,
        this.active ? h('div', { class: 'review-actions' },
          open ? h('button', { class: 'btn', type: 'button', onclick: () => this.acceptAll() }, 'Accept all remaining') : null,
          open ? h('button', { class: 'btn btn_quiet', type: 'button', onclick: () => this.rejectAll() }, 'Reject all remaining') : null,
          this.running ? h('button', { class: 'btn btn_quiet', type: 'button', onclick: () => this.cancel() }, 'Cancel review') : null,
        ) : null,
      ),
      h('div', { class: 'review-rows' }, ...(this.rows.length ? this.rows.map(row => this.renderRow(row)) : this.checklist.rules.map(renderRule))),
    );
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
      finding.change ? h('p', { class: 'section-label' }, 'Proposed change') : null,
      finding.change ? renderDiff(finding.change) : null,
      h('p', { class: 'review-links' }, 'Source: ', ...sourcesOf(finding, this.checklist.name).flatMap((source, index) => [
        index ? ', ' : null,
        h('a', { href: source.url, target: '_blank', rel: 'noopener' }, source.title),
      ])),
      row.error ? h('p', { class: 'msg msg_error' }, row.error) : null,
      row.decision === 'open' ? h('div', { class: 'review-actions' },
        h('button', { class: 'btn', type: 'button', onclick: () => this.decide(row, true) }, 'Accept'),
        h('button', { class: 'btn btn_quiet', type: 'button', onclick: () => this.decide(row, false) }, 'Reject'),
      ) : h('p', { class: 'review-note' }, 'The review proposed no change for this finding.'),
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

function renderDiff({ before, after }: { before: string; after: string }): HTMLElement {
  return h('p', { class: 'review-diff' }, ...diffWords(before, after).map(part =>
    part.type === 'same' ? part.text : h(part.type === 'added' ? 'ins' : 'del', {}, part.text)));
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
