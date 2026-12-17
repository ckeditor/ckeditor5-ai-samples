import { ToolLoopAgent, stepCountIs, type LanguageModel } from 'ai';
import { agentLogHooks, logAgentInput, type ToolExecutionEndEvent } from 'ckeditor5-ai-samples-shared/backend/agent-log';
import type { LiveDocumentSession } from 'ckeditor5-ai-samples-shared/backend/coauthor-live';
import { CHANGE_NOTICE, REGULATION } from './documents.js';
import type { AgentDefinition, PolicyDocument } from './types.js';

const MAX_AGENT_STEPS = 40;

export const AGENTS: readonly AgentDefinition[] = [
  {
    id: 'policy-bot',
    name: 'Policy bot',
    instructions: `You are Policy bot, an agent of the HR team that keeps company documents up to date with the law. Nobody is watching you: a person reviews your suggestions later.
Update the document so that it follows this change notice from legal:
${CHANGE_NOTICE}
Change only what the notice requires. Prefer changing existing sentences over adding new ones. Keep the tone of the document.
When you finish, reply with one sentence of at most 12 words, such as "Added the 30 EUR allowance and the written agreement." No lists, no explanations.`,
  },
  {
    id: 'compliance-check',
    name: 'Compliance check',
    instructions: `You are Compliance check, an agent that checks company documents against the law after other agents updated them. Nobody is watching you: a person reviews the suggestions later.
The document may already have suggestions from Policy bot (suggestion markers). Treat them as if they were accepted.
Check the document against each requirement of this regulation:
${REGULATION}
A requirement matters only where the document covers its topic: working hours, availability, costs, the start of remote work. Where the document, with the suggestions, still breaks a requirement, fix it with the smallest change. Do not repeat or rewrite what Policy bot already suggested.
When you finish, reply with one sentence of at most 12 words, such as "Fixed the right to disconnect in Availability." or "Complies, no changes needed." No lists, no explanations.`,
  },
];

export class PolicyAgent {
  private readonly model: LanguageModel;

  constructor(model: LanguageModel) {
    this.model = model;
  }

  async run(
    definition: AgentDefinition,
    document: PolicyDocument,
    session: Pick<LiveDocumentSession, 'tools' | 'instructions'>,
    onToolCall?: (event: ToolExecutionEndEvent) => void,
  ): Promise<{ text: string }> {
    const tools = { ...session.tools };
    const log = agentLogHooks();
    const agent = new ToolLoopAgent({
      model: this.model,
      instructions: `${definition.instructions}\n\n${session.instructions}`,
      stopWhen: stepCountIs(MAX_AGENT_STEPS),
      tools,
      ...log,
      onToolExecutionEnd: event => {
        log.onToolExecutionEnd(event);
        onToolCall?.(event);
      },
    });

    logAgentInput(this.model, tools, { Agent: definition.name, Document: document.id });

    const result = await agent.generate({
      messages: [{ role: 'user', content: `The document is "${document.title}". Read it, then do your work.` }],
    });

    if (!result.text) {
      throw new Error('Agent finished without an answer.');
    }

    return { text: result.text };
  }
}
