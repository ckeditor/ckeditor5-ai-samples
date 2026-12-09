import { randomUUID } from 'node:crypto';
import type { ModelMessage } from 'ai';
import type { CoauthorLiveSessions } from 'ckeditor5-ai-samples-shared/backend/coauthor-live';
import { ConversationStore, toModelMessages } from 'ckeditor5-ai-samples-shared/backend/conversations';
import { requireUser } from 'ckeditor5-ai-samples-shared/backend/routes';
import type { Step, StepStream } from 'ckeditor5-ai-samples-shared/backend/steps';
import type { AgentScope, SectionScopedAgent } from './agent.js';
import type { SectionBoundaryChecker } from './sections.js';
import { ReportStepReporter } from './steps.js';
import type { ChatRequest, ChatResponse, ConversationTurn } from './types.js';
import { USERS, type User } from './users.js';

export type SectionChatConfig = {
  sections: SectionBoundaryChecker;
  sessions: Pick<CoauthorLiveSessions, 'open'>;
  agent: Pick<SectionScopedAgent, 'run'>;
  steps: Pick<StepStream, 'emit'>;
  users?: readonly User[];
};

function describeOutcome(turn: ConversationTurn): string {
  if (turn.rejectedSections?.length) {
    return `Edits rejected: they changed ${turn.rejectedSections.join(', ')}, which the team cannot change.`;
  }

  return turn.edited ? 'Edits added to the report as suggestions.' : 'No document edits.';
}

/**
 * Coordinates chat turns on the live report: opens a Coauthor session, runs the agent, checks section boundaries,
 * and applies edits as suggestions only when every change is inside the user's team sections.
 */
export class SectionChatService {
  private readonly sections: SectionBoundaryChecker;
  private readonly sessions: Pick<CoauthorLiveSessions, 'open'>;
  private readonly agent: Pick<SectionScopedAgent, 'run'>;
  private readonly steps: Pick<StepStream, 'emit'>;
  private readonly users: readonly User[];
  private readonly conversations = new ConversationStore<ConversationTurn>();

  constructor({ sections, sessions, agent, steps, users = USERS }: SectionChatConfig) {
    this.sections = sections;
    this.sessions = sessions;
    this.agent = agent;
    this.steps = steps;
    this.users = users;
  }

  requireUser(userId: unknown): User {
    return requireUser(this.users, userId);
  }

  getAccess(userId: unknown) {
    const user = this.requireUser(userId);

    return {
      user,
      editableSectionIds: this.sections.editableSectionIds(user.team),
      sections: this.sections.all.map(({ id, title, owner, readOnly }) => ({ id, title, owner, readOnly })),
    };
  }

  async sendMessage(request: ChatRequest): Promise<ChatResponse> {
    const user = this.requireUser(request.userId);
    const history = toModelMessages(this.conversations.turnsOf(request.conversationId, user.id), describeOutcome);
    const conversationId = request.conversationId ?? randomUUID();
    const turn = await this.runTurn(request, user, history);

    this.conversations.add(conversationId, user.id, turn);

    return { conversationId, ...turn };
  }

  private async runTurn(request: ChatRequest, user: User, history: ModelMessage[]): Promise<ConversationTurn> {
    const editableIds = this.sections.editableSectionIds(user.team);
    const scope: AgentScope = {
      user,
      editable: this.sections.all.filter(section => editableIds.includes(section.id)),
      readOnly: this.sections.all.filter(section => !editableIds.includes(section.id)),
    };
    const emit = (step: Step) => this.steps.emit(user.id, step);

    let edited = false;
    let rejectedSections: string[] | undefined;
    let processingError: string | undefined;

    const session = await this.sessions.open({
      actor: { id: `assistant-${user.id}`, name: `${user.name}'s assistant` },
      mode: 'suggest',
    });

    emit({ kind: 'open', text: 'Opened the live report', tag: 'suggestions only' });

    try {
      const baseline = await session.readWorkingCopy();
      const reporter = new ReportStepReporter(baseline.html, this.sections, emit);
      const result = await this.agent.run(request, history, session, scope, reporter);

      try {
        const workingCopy = await session.readWorkingCopy();

        if (workingCopy.workingCopyVersion > 0) {
          const check = this.sections.check(baseline.html, workingCopy.html, editableIds);

          if (check.ok) {
            const changed = check.changedSectionIds.map(id => this.sections.shortTitle(id)).join(', ');

            emit({ kind: 'check', text: `Checked the edits: only ${changed || 'your sections'}`, tag: 'checked' });
            await session.apply();
            edited = true;
            emit({ kind: 'done', text: 'Added the edits to the report as suggestions' });
          } else {
            rejectedSections = check.touchedSectionIds.map(id => this.sections.shortTitle(id));
            emit({ kind: 'refusal', text: `Rejected the edits: they change ${rejectedSections.join(', ')}`, tag: 'not your section' });
          }
        } else {
          emit({ kind: 'done', text: 'No edits to the report' });
        }
      } catch {
        processingError = 'Applying the edits failed.';
      }

      return {
        id: randomUUID(),
        userMsg: request.userMsg,
        assistantMsg: result.text,
        edited,
        ...(rejectedSections ? { rejectedSections } : {}),
        ...(processingError === undefined ? {} : { processingError }),
      };
    } finally {
      await session.close();
    }
  }
}
