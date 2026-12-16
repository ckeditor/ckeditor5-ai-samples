import { ToolLoopAgent, stepCountIs, type LanguageModel, type ModelMessage } from 'ai';
import { agentLogHooks } from 'ckeditor5-ai-samples-shared/backend/agent-log';
import type { LiveDocumentSession } from 'ckeditor5-ai-samples-shared/backend/coauthor-live';
import type { Section } from './sections.js';
import type { ReportStepReporter } from './steps.js';
import type { ChatRequest } from './types.js';
import type { User } from './users.js';

export type AgentScope = {
  user: User;
  editable: Section[];
  readOnly: Section[];
};

const MAX_AGENT_STEPS = 200;

const AGENT_INSTRUCTIONS = `You are the document assistant of one person in a team that writes a long financial report together with other teams. Several people have the report open at the same time.
You work on the live report through the document tools. Search and read the parts you need before you answer or edit.
Never invent a fact or a figure.
Your edits arrive in the report as suggestions after you finish. Never say that a change is accepted. Say what you changed.
When you finish, reply in plain text, in at most three sentences.`;

/**
 * Runs one AI SDK agent loop against a live Coauthor session, scoped to a user's team sections.
 */
export class SectionScopedAgent {
  private readonly model: LanguageModel;

  constructor(model: LanguageModel) {
    this.model = model;
  }

  async run(
    request: ChatRequest,
    history: ModelMessage[],
    session: LiveDocumentSession,
    scope: AgentScope,
    steps?: ReportStepReporter,
  ): Promise<{ text: string }> {
    const log = agentLogHooks();
    const agent = new ToolLoopAgent({
      model: this.model,
      instructions: `${AGENT_INSTRUCTIONS}\n\n${this.scopeInstructions(scope)}\n\n${session.instructions}`,
      stopWhen: stepCountIs(MAX_AGENT_STEPS),
      tools: { ...session.tools },
      ...log,
      onToolExecutionEnd: event => {
        log.onToolExecutionEnd(event);
        steps?.onToolExecutionEnd(event);
      },
    });

    const result = await agent.generate({
      messages: [...history, { role: 'user', content: request.userMsg }],
    });

    if (!result.text) {
      throw new Error('Agent finished without an answer.');
    }

    return { text: result.text };
  }

  private scopeInstructions({ user, editable, readOnly }: AgentScope): string {
    const list = (items: Section[]) => items.map(section => `- ${section.title}`).join('\n');
    const owned = (items: Section[]) => items
      .map(section => `- ${section.title} (${section.readOnly ? 'read-only for everyone' : `${section.owner} team`})`)
      .join('\n');

    return [
      `You work for ${user.name} of the ${user.team} team. You can read the whole report, but you can change only the sections of the ${user.team} team:\n${list(editable)}`,
      `You cannot change any other section. If the person asks for a change in one of them, make no edit, and say whose section it is. The other sections are:\n${owned(readOnly)}`,
      'Each section starts with an h2 heading. Never add, remove, move, or edit an h2 heading, and change nothing before the first h2 heading. '
        + 'Otherwise the backend rejects all your edits of the request.',
    ].join('\n\n');
  }
}
