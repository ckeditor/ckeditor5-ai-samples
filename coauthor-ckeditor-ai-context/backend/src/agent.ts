import { Output, ToolLoopAgent, generateText, stepCountIs, type LanguageModel } from 'ai';
import { z } from 'zod';
import { agentLogHooks, logAgentInput, type ToolExecutionEndEvent } from 'ckeditor5-ai-samples-shared/backend/agent-log';
import type { LiveDocumentSession } from 'ckeditor5-ai-samples-shared/backend/coauthor-live';
import { logFlow } from 'ckeditor5-ai-samples-shared/backend/log';
import type { Convention, DocumentFindings, Finding, WorkspaceDocument } from './types.js';

const MAX_AGENT_STEPS = 20;

export const MAX_CONVENTIONS = 10;

export const AGENT = { id: 'conventions-agent', name: 'Conventions agent' };

export const READ_TOOLS = ['readDocument', 'searchDocument', 'readComments', 'readSuggestions'];

export const READ_INSTRUCTIONS = `You are Conventions agent. You learn the writing conventions of a company from its recent documents. Nobody is watching you.
Read the document and its comment threads, the open and the resolved ones. Find the conventions that they show: terms and names, spelling and capital letters, the formats of dates, times, numbers and amounts, and rules of style.
A convention counts when a reviewer states it in a comment, or when the text follows it every time.
Leave out what belongs to the subject of this one document, such as its facts, its numbers and its deadlines.
For each convention give the rule as one sentence that a writer can follow in any document, a short quote from the text or from a comment that shows it, and where the quote is from.
You only read. You have no tool that changes the document.`;

export const MERGE_INSTRUCTIONS = `You get the writing conventions that an agent found in the recent documents of one company, as JSON. Make one list of at most ${MAX_CONVENTIONS} house conventions from them.
Merge the findings that state the same rule. Write each rule as one short sentence that says what to write and what not to write, such as: Write "working days", not "business days".
Put the evidence of each finding under the rule that it supports, with its documentId, quote and from as they are.
When the list is too long, keep the conventions that a reviewer states in a comment, and those with evidence in more than one document.`;

const findingsSchema = z.object({
  findings: z.array(z.object({ rule: z.string(), quote: z.string(), from: z.enum(['text', 'comment']) })),
});

const conventionsSchema = z.object({
  conventions: z.array(
    z.object({
      rule: z.string(),
      evidence: z.array(z.object({ documentId: z.string(), quote: z.string(), from: z.enum(['text', 'comment']) })),
    }),
  ),
});

export class ConventionsAgent {
  private readonly model: LanguageModel;

  constructor(model: LanguageModel) {
    this.model = model;
  }

  async read(
    document: WorkspaceDocument,
    session: Pick<LiveDocumentSession, 'tools' | 'instructions'>,
    onToolCall?: (event: ToolExecutionEndEvent) => void,
  ): Promise<Finding[]> {
    const tools = { ...session.tools };
    const log = agentLogHooks();
    const agent = new ToolLoopAgent({
      model: this.model,
      instructions: `${READ_INSTRUCTIONS}\n\n${session.instructions}`,
      stopWhen: stepCountIs(MAX_AGENT_STEPS),
      tools,
      output: Output.object({ schema: findingsSchema }),
      ...log,
      onToolExecutionEnd: event => {
        log.onToolExecutionEnd(event);
        onToolCall?.(event);
      },
    });

    logAgentInput(this.model, tools, { Agent: AGENT.name, Document: document.id });

    const result = await agent.generate({
      messages: [{ role: 'user', content: `The document is "${document.title}". Read it and its comments, then list its conventions.` }],
    });

    return result.output.findings;
  }

  async merge(found: readonly DocumentFindings[]): Promise<Convention[]> {
    const result = await generateText({
      model: this.model,
      instructions: MERGE_INSTRUCTIONS,
      prompt: JSON.stringify(found),
      output: Output.object({ schema: conventionsSchema }),
    });
    const conventions = result.output.conventions.slice(0, MAX_CONVENTIONS);

    logFlow('Conventions merged', { Conventions: conventions.map(convention => convention.rule) });

    return conventions;
  }
}
