import { ToolLoopAgent, stepCountIs, tool, type LanguageModel, type ModelMessage } from 'ai';
import { agentLogHooks } from 'ckeditor5-ai-samples-shared/backend/agent-log';
import type { SnapshotDocumentSession } from 'ckeditor5-ai-samples-shared/backend/coauthor-snapshot';
import { z } from 'zod';

const MAX_AGENT_STEPS = 200;

const AGENT_INSTRUCTIONS = `You are a document assistant. The person has a document open in the editor, together with other people. You answer questions about it and make the edits they ask for.
You work on a copy of the document through the document tools. Search and read the parts you need before you answer or edit.
For any fact about company policy, call lookupPolicyFacts. Never invent a fact.
Your edits do not reach the document until the person reviews them. Never say that a change is applied. Say what you changed.
The document of the current request is the source of truth. The person may have rejected edits that you proposed earlier, and other people may have edited the document.
When you finish, reply in plain text, in at most three sentences.`;

const POLICY_FACTS = {
  'core-hours': {
    EMEA: '10:00–15:00 CET',
    APAC: '09:00–14:00 SGT',
    Americas: '11:00–16:00 ET',
  },
  eligibility: {
    'full-time': 'Eligible after probation.',
    'part-time': 'Eligible after probation, pro rata to contracted days.',
    contractors: 'Not covered by this policy since 2026-07-01. Their agreement sets the terms.',
  },
  'remote-days': {
    Engineering: 'Up to 5, approved by the team lead.',
    Sales: 'Up to 3, approved by the regional manager.',
    Support: 'Up to 4, approved by the support manager.',
    Finance: 'Up to 2, approved by the finance director.',
  },
};

const BUSINESS_TOOLS = {
  lookupPolicyFacts: tool({
    description: 'Look up the approved facts of the remote work policy in the HR system. '
      + 'Use it for any fact that the document should state; never invent one.',
    inputSchema: z.object({ topic: z.enum(Object.keys(POLICY_FACTS) as [keyof typeof POLICY_FACTS]) }),
    execute: async ({ topic }) => POLICY_FACTS[topic],
  }),
};

export type AgentSession = Pick<SnapshotDocumentSession, 'tools' | 'instructions'>;

export interface ChatAgent {
  run(userMsg: string, history: ModelMessage[], session: AgentSession): Promise<{ text: string }>;
}

/**
 * Runs one tool-calling agent turn with policy lookup tools and the Coauthor document tools.
 */
export class PolicyChatAgent implements ChatAgent {
  private readonly model: LanguageModel;

  constructor(model: LanguageModel) {
    this.model = model;
  }

  async run(userMsg: string, history: ModelMessage[], session: AgentSession): Promise<{ text: string }> {
    const agent = new ToolLoopAgent({
      model: this.model,
      instructions: `${AGENT_INSTRUCTIONS}\n\n${session.instructions}`,
      stopWhen: stepCountIs(MAX_AGENT_STEPS),
      tools: { ...BUSINESS_TOOLS, ...session.tools },
      ...agentLogHooks(),
    });

    const result = await agent.generate({
      messages: [...history, { role: 'user', content: userMsg }],
    });

    if (!result.text) {
      throw new Error('Agent finished without an answer.');
    }

    return { text: result.text };
  }
}
