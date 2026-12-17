import type { CoauthorLiveSessions, LiveDocumentSession } from 'ckeditor5-ai-samples-shared/backend/coauthor-live';
import { errorDetails, logFlow } from 'ckeditor5-ai-samples-shared/backend/log';
import type { PolicyAgent } from './agent.js';
import type { PolicyStore } from './cloud-services.js';
import { describeToolCall } from './steps.js';
import type { AgentDefinition, AgentProgress, JobState, PolicyDocument } from './types.js';

export type PolicyJobConfig = {
  documents: readonly PolicyDocument[];
  agents: readonly AgentDefinition[];
  store: Pick<PolicyStore, 'reset'>;
  sessions: Pick<CoauthorLiveSessions, 'open'>;
  agent: Pick<PolicyAgent, 'run'>;
  onChange: (state: JobState) => void;
  startsFresh?: boolean;
};

export class PolicyJob {
  readonly state: JobState = { status: 'idle', startedAt: null, finishedAt: null, documents: {} };

  private readonly documents: readonly PolicyDocument[];
  private readonly agents: readonly AgentDefinition[];
  private readonly store: Pick<PolicyStore, 'reset'>;
  private readonly sessions: Pick<CoauthorLiveSessions, 'open'>;
  private readonly agent: Pick<PolicyAgent, 'run'>;
  private readonly onChange: (state: JobState) => void;
  private fresh: boolean;

  constructor({ documents, agents, store, sessions, agent, onChange, startsFresh = false }: PolicyJobConfig) {
    this.documents = documents;
    this.agents = agents;
    this.store = store;
    this.sessions = sessions;
    this.agent = agent;
    this.onChange = onChange;
    this.fresh = startsFresh;

    for (const document of documents) {
      this.state.documents[document.id] = {};
    }
  }

  get busy(): boolean {
    return this.state.status === 'preparing' || this.state.status === 'running';
  }

  async run(): Promise<void> {
    if (this.busy) {
      return;
    }

    Object.assign(this.state, { status: 'preparing', startedAt: Date.now(), finishedAt: null, error: undefined });

    for (const document of this.documents) {
      this.state.documents[document.id] = {};
    }

    this.emit();

    try {
      if (!this.fresh) {
        await this.store.reset(this.documents);
      }
    } catch (error) {
      Object.assign(this.state, { status: 'failed', finishedAt: Date.now(), error: errorDetails(error).message });
      logFlow('The job could not start', { Error: errorDetails(error) }, 'error');
      this.emit();

      return;
    }

    this.fresh = false;
    this.state.status = 'running';
    this.emit();

    await Promise.all(
      this.documents.map(async document => {
        for (const agent of this.agents) {
          await this.runOne(document, agent);
        }
      }),
    );

    Object.assign(this.state, { status: 'done', finishedAt: Date.now() });
    this.emit();
  }

  private async runOne(document: PolicyDocument, agent: AgentDefinition): Promise<void> {
    const progress: AgentProgress = { status: 'working', suggestions: 0, steps: [], summary: '', startedAt: Date.now() };

    this.state.documents[document.id][agent.id] = progress;
    this.emit();

    let session: LiveDocumentSession | undefined;

    try {
      session = await this.sessions.open({ documentId: document.id, actor: { id: agent.id, name: agent.name }, mode: 'suggest' });
      progress.steps.push({
        kind: 'open',
        text: 'Opened the live document',
        tag: 'suggestions only',
        call: 'REST: POST /sessions (mode: suggest)',
      });
      this.emit();

      const result = await this.agent.run(agent, document, session, event => {
        const { step, suggestions } = describeToolCall(event);

        progress.steps.push(step);
        progress.suggestions += suggestions;
        this.emit();
      });

      progress.summary = result.text;
      progress.status = 'done';
    } catch (error) {
      progress.status = 'error';
      progress.summary = errorDetails(error).message;
      logFlow(`${agent.name} failed on ${document.id}`, { Error: errorDetails(error) }, 'error');
    } finally {
      progress.finishedAt = Date.now();
      await session?.close().catch(error => logFlow('Closing the session failed', { Error: errorDetails(error) }, 'error'));
      this.emit();
    }
  }

  private emit(): void {
    this.onChange(this.state);
  }
}
