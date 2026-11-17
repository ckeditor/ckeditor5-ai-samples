import { createAmazonBedrock } from '@ai-sdk/amazon-bedrock';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import { createXai } from '@ai-sdk/xai';
import { ToolLoopAgent, stepCountIs, tool, type LanguageModel, type ModelMessage } from 'ai';
import { z } from 'zod';
import type { DocumentSession } from './coauthor.js';
import { errorDetails, logFlow } from './log.js';
import type { ChatRequest } from './types.js';

const MAX_AGENT_STEPS = 200;
const LOGGED_RESULT_LENGTH = 600;

const AGENT_INSTRUCTIONS = `You are a document assistant. The person has a document open in the editor. You answer questions about it and make the edits they ask for.
You work on the document through the document tools. Search and read the parts you need before you answer or edit.
For any fact about company policy, call lookupPolicyFacts. Never invent a fact.
The backend writes all your edits into the document right after you finish, before the person reads your reply. Say what you changed. Other people and their assistants may edit the document at the same time.
The document is the source of truth. The person may have rejected suggestions that you made earlier.
When you finish, reply in plain text, in at most three sentences.`;

// Your systems: `lookupPolicyFacts` stands in for what your agent already reads, such as an HR database, a policy
// register or a CRM. The agent calls it next to the document tools of Coauthor, in the same loop.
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

/**
 * One loop of your agent. It has its own tools and the document tools of Coauthor, and edits the document itself.
 * There is no second agent: Coauthor checks each edit against the editor and answers in a few lines, so the agent can
 * correct a rejected edit in the same loop.
 */
export async function runAgent(model: LanguageModel, request: ChatRequest, history: ModelMessage[], session: DocumentSession) {
  const tools = { ...BUSINESS_TOOLS, ...session.tools };
  const agent = new ToolLoopAgent({
    model,
    // The instructions of Coauthor say how to read and edit the document with its tools.
    instructions: `${AGENT_INSTRUCTIONS}\n\n${session.instructions}`,
    stopWhen: stepCountIs(MAX_AGENT_STEPS),
    tools,
    onStepEnd: ({ stepNumber, text, finishReason }) => {
      if (text) logFlow(`Agent step ${stepNumber + 1} — model reply`, { Text: text, 'Stop reason': finishReason });
    },
    onToolExecutionStart: ({ toolCall }) => {
      logFlow(`Tool call — ${toolCall.toolName}`, { Arguments: toolCall.input });
    },
    onToolExecutionEnd: ({ toolCall, toolOutput }) => {
      const failed = toolOutput.type === 'tool-error';
      logFlow(`Tool ${failed ? 'failed' : 'result'} — ${toolCall.toolName}`, {
        ...(failed ? { Error: errorDetails(toolOutput.error) } :
          { Result: shorten(JSON.stringify(toolOutput.output)) }),
      }, failed ? 'error' : 'info');
    },
  });

  logFlow('Agent input', {
    Model: typeof model === 'string' ? model : model.modelId,
    Message: request.userMsg,
    ...(history.length ? { History: history } : {}),
    'Available tools': Object.keys(tools).join(', '),
  });
  // The document stays out of the conversation: the agent searches and reads the parts it needs with the document tools.
  // So the instructions stay cacheable, and a large document does not fill the context on every turn.
  const result = await agent.generate({
    messages: [...history, { role: 'user', content: request.userMsg }],
  });
  if (!result.text) throw new Error('Agent finished without an answer.');
  return { text: result.text };
}

// The providers the agent can run on. Each is given the API key explicitly (`MODEL_API_KEY`), rather than reading its
// own environment variable. For Amazon Bedrock that is a Bedrock API key; its region comes from the standard
// `AWS_REGION` variable. To add a provider, install its AI SDK provider package and add an entry here.
const PROVIDERS = {
  openai: createOpenAI,
  anthropic: createAnthropic,
  xai: createXai,
  google: createGoogleGenerativeAI,
  'amazon-bedrock': createAmazonBedrock,
};

export function createModel(provider: string, modelId: string, apiKey: string): Exclude<LanguageModel, string> {
  if (!Object.hasOwn(PROVIDERS, provider)) {
    throw new Error(`Unsupported MODEL_PROVIDER "${provider}". Supported: ${Object.keys(PROVIDERS).join(', ')}.`);
  }

  return PROVIDERS[provider as keyof typeof PROVIDERS]({ apiKey })(modelId);
}

function shorten(text: string): string {
  return text.length > LOGGED_RESULT_LENGTH ? `${text.slice(0, LOGGED_RESULT_LENGTH)}… (${text.length} characters)` : text;
}
