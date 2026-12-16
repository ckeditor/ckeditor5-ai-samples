import type { CoauthorLiveSessions, LiveDocumentSession } from 'ckeditor5-ai-samples-shared/backend/coauthor-live';
import { errorDetails, logFlow } from 'ckeditor5-ai-samples-shared/backend/log';
import type { PolicyAgent } from './agent.js';
import type { PolicyStore } from './cloud-services.js';
import { describeToolCall } from './steps.js';
import type { AgentDefinition, AgentProgress, JobState, PolicyDocument } from './types.js';

// Passed in, so the tests can replace Cloud Services, the Coauthor sessions and the agents with fakes.
export type PolicyJobConfig = {
  documents: readonly PolicyDocument[];
  /** The agents, in the order in which they work on each policy. */
  agents: readonly AgentDefinition[];
  /** Creates the policies again from their first text. */
  store: Pick<PolicyStore, 'reset'>;
  sessions: Pick<CoauthorLiveSessions, 'open'>;
  agent: Pick<PolicyAgent, 'run'>;
  /** Gets the whole run after each change of it. */
  onChange: (state: JobState) => void;
  /**
   * The policies were just created, for example when the backend started, so the first run uses them as they are. A
   * person may have them open already, to watch the suggestions arrive. Every later run creates them again.
   */
  startsFresh?: boolean;
};

/**
 * The job: when a regulation changes, the agents work through every policy, one agent after the other. Nobody watches
 * them. Each agent runs in its own Coauthor session on the live document, as a named actor, in suggest mode, so its
 * changes wait in the document for a person to accept or reject them.
 */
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

  /** `true` while a run is under way. A second run waits for the first one to finish. */
  get busy(): boolean {
    return this.state.status === 'preparing' || this.state.status === 'running';
  }

  /** One run: create the policies again, then run the agents on each of them. */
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

    // The policies run side by side. In each, the next agent starts when the one before it is done, and reads the
    // document with its suggestions. `runOne()` catches the failures of its agent.
    await Promise.all(this.documents.map(async document => {
      for (const agent of this.agents) {
        await this.runOne(document, agent);
      }
    }));

    Object.assign(this.state, { status: 'done', finishedAt: Date.now() });
    this.emit();
  }

  // One agent on one policy: open its session, run it, close the session. A failure stops this agent only.
  private async runOne(document: PolicyDocument, agent: AgentDefinition): Promise<void> {
    const progress: AgentProgress = { status: 'working', suggestions: 0, steps: [], summary: '', startedAt: Date.now() };

    this.state.documents[document.id][agent.id] = progress;
    this.emit();

    let session: LiveDocumentSession | undefined;

    try {
      session = await this.sessions.open({ documentId: document.id, actor: { id: agent.id, name: agent.name }, mode: 'suggest' });
      progress.steps.push({ kind: 'open', text: 'Opened the live document', tag: 'suggestions only', call: 'REST: POST /sessions (mode: suggest)' });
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
