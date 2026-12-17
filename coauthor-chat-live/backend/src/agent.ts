import { ToolLoopAgent, stepCountIs, tool, type LanguageModel, type ModelMessage } from 'ai';
import { agentLogHooks, logAgentInput } from 'ckeditor5-ai-samples-shared/backend/agent-log';
import { z } from 'zod';
import type { DocumentSession } from './coauthor.js';
import type { ChatRequest } from './types.js';

const MAX_AGENT_STEPS = 200;

const AGENT_INSTRUCTIONS = `You are a document assistant. The person has a document open in the editor. You answer questions about it and make the edits they ask for.
You work on the document through the document tools. Search and read the parts you need before you answer or edit.
For any fact about company policy, call lookupPolicyFacts. Never invent a fact.
The backend writes all your edits into the document right after you finish, before the person reads your reply. Say what you changed. Other people and their assistants may edit the document at the same time.
The document is the source of truth. The person may have rejected suggestions that you made earlier.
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
    description:
      'Look up the approved facts of the remote work policy in the HR system. ' +
      'Use it for any fact that the document should state; never invent one.',
    inputSchema: z.object({ topic: z.enum(Object.keys(POLICY_FACTS) as [keyof typeof POLICY_FACTS]) }),
    execute: async ({ topic }) => POLICY_FACTS[topic],
  }),
};

export async function runAgent(model: LanguageModel, request: ChatRequest, history: ModelMessage[], session: DocumentSession) {
  const tools = { ...BUSINESS_TOOLS, ...session.tools };
  const agent = new ToolLoopAgent({
    model,
    instructions: `${AGENT_INSTRUCTIONS}\n\n${session.instructions}`,
    stopWhen: stepCountIs(MAX_AGENT_STEPS),
    tools,
    ...agentLogHooks(),
  });

  logAgentInput(model, tools, {
    Message: request.userMsg,
    ...(history.length ? { History: history } : {}),
  });
  const result = await agent.generate({
    messages: [...history, { role: 'user', content: request.userMsg }],
  });
  if (!result.text) throw new Error('Agent finished without an answer.');
  return { text: result.text };
}
