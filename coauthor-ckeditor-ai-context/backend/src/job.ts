import type { CoauthorLiveSessions, LiveDocumentSession } from 'ckeditor5-ai-samples-shared/backend/coauthor-live';
import { errorDetails, logFlow } from 'ckeditor5-ai-samples-shared/backend/log';
import { AGENT, type ConventionsAgent } from './agent.js';
import type { ContextLibrary } from './context-library.js';
import { describeToolCall } from './steps.js';
import type { DocumentFindings, DocumentProgress, JobState, WorkspaceDocument } from './types.js';

export type ConventionsJobConfig = {
  documents: readonly WorkspaceDocument[];
  sessions: Pick<CoauthorLiveSessions, 'open'>;
  agent: Pick<ConventionsAgent, 'read' | 'merge'>;
  library: Pick<ContextLibrary, 'write'>;
  onChange: (state: JobState) => void;
};

export class ConventionsJob {
  readonly state: JobState = { status: 'idle', startedAt: null, finishedAt: null, documents: {}, conventions: [], writtenAt: null };

  private readonly documents: readonly WorkspaceDocument[];
  private readonly sessions: Pick<CoauthorLiveSessions, 'open'>;
  private readonly agent: Pick<ConventionsAgent, 'read' | 'merge'>;
  private readonly library: Pick<ContextLibrary, 'write'>;
  private readonly onChange: (state: JobState) => void;

  constructor({ documents, sessions, agent, library, onChange }: ConventionsJobConfig) {
    this.documents = documents;
    this.sessions = sessions;
    this.agent = agent;
    this.library = library;
    this.onChange = onChange;
  }

  get busy(): boolean {
    return this.state.status === 'running';
  }

  async run(): Promise<void> {
    if (this.busy) {
      return;
    }

    Object.assign(this.state, { status: 'running', startedAt: Date.now(), finishedAt: null, error: undefined, documents: {} });
    this.emit();

    const found = await Promise.all(this.documents.map(document => this.readOne(document)));

    try {
      if (!found.some(document => document.findings.length)) {
        throw new Error('The agent found no conventions, so the context stays as it is.');
      }

      const conventions = await this.agent.merge(found);

      await this.library.write(conventions.map(convention => convention.rule));
      Object.assign(this.state, { status: 'done', conventions, writtenAt: Date.now() });
    } catch (error) {
      Object.assign(this.state, { status: 'failed', error: errorDetails(error).message });
      logFlow('The context was not updated', { Error: errorDetails(error) }, 'error');
    }

    this.state.finishedAt = Date.now();
    this.emit();
  }

  private async readOne(document: WorkspaceDocument): Promise<DocumentFindings> {
    const progress: DocumentProgress = { status: 'working', findings: 0, steps: [], summary: '', startedAt: Date.now() };
    const found: DocumentFindings = { documentId: document.id, title: document.title, findings: [] };

    this.state.documents[document.id] = progress;
    this.emit();

    let session: LiveDocumentSession | undefined;

    try {
      session = await this.sessions.open({ documentId: document.id, actor: AGENT });
      progress.steps.push({ kind: 'open', text: 'Opened the live document', tag: 'read only', call: 'REST: POST /sessions' });
      this.emit();

      found.findings = await this.agent.read(document, session, event => {
        progress.steps.push(describeToolCall(event));
        this.emit();
      });
      progress.findings = found.findings.length;
      progress.status = 'done';
    } catch (error) {
      progress.status = 'error';
      progress.summary = errorDetails(error).message;
      logFlow(`${AGENT.name} failed on ${document.id}`, { Error: errorDetails(error) }, 'error');
    } finally {
      progress.finishedAt = Date.now();
      await session?.close().catch(error => logFlow('Closing the session failed', { Error: errorDetails(error) }, 'error'));
      this.emit();
    }

    return found;
  }

  private emit(): void {
    this.onChange(this.state);
  }
}
