import { ToolLoopAgent, stepCountIs, type LanguageModel, type ToolSet } from 'ai';
import { agentLogHooks } from 'ckeditor5-ai-samples-shared/backend/agent-log';
import type { Checklist } from '../../checklist/types.js';
import { CHECK_TOOL } from './check-service.js';

const MAX_AGENT_STEPS = 200;

/**
 * Runs a sequential `ToolLoopAgent` that goes through the checks of a checklist, one section of the document at a
 * time, with the Coauthor document tools and the check service. Its instructions come from the checklist, so a
 * different checklist needs no change here.
 */
export class ChecklistReviewAgent {
  readonly instructions: string;

  private readonly model: LanguageModel;
  private readonly prompt: string;

  constructor(model: LanguageModel, checklist: Checklist) {
    this.model = model;
    this.instructions = buildInstructions(checklist);
    this.prompt = `Review the document against "${checklist.name}".`;
  }

  async run(coauthorInstructions: string, tools: ToolSet, abortSignal: AbortSignal): Promise<void> {
    const agent = new ToolLoopAgent({
      model: this.model,
      instructions: `${this.instructions}\n\n${coauthorInstructions}`,
      stopWhen: stepCountIs(MAX_AGENT_STEPS),
      tools,
      toolCallConcurrency: 1,
      providerOptions: {
        anthropic: { disableParallelToolUse: true },
        openai: { parallelToolCalls: false },
      },
      ...agentLogHooks(),
    });

    await agent.generate({ prompt: this.prompt, abortSignal });
  }
}

function buildInstructions(checklist: Checklist): string {
  const titles = new Map(checklist.checks.map(check => [check.id, check.title]));
  const checks = checklist.checks.map(check => {
    const missing = check.insertAfter
      ? ` If the document has no such section, insert it after "${titles.get(check.insertAfter)}".`
      : '';

    return `- ${check.id}: ${check.title} (rule ${check.rule.id}).${missing}`;
  });
  const guidance = checklist.guidance ? `\n- ${checklist.guidance}` : '';

  return `You review ${checklist.subject} against the checklist "${checklist.name}". The document is open in a person's editor. You work on a copy of it through the document tools.

A section of the document is a heading with the blocks below it. Each check of the checklist covers one section. Go through the checks in the order of the list below. For each check, do these steps, and finish them before you start the next check:
1. Find the section in the document and read it.
2. Call ${CHECK_TOOL} once, with the ID of the check and the full text of the section from the document. If the document has no such section, pass an empty text.
3. Act on the verdict of the check:
   - "aligned": change nothing.
   - "deviation": change the text of the section so that it meets the rule. Change only what the rule needs, and keep the rest of the section and the style of the document. The check result has a preferred wording. Edit the text inside the existing blocks, and never change a heading.
   - "missing": insert a new section at the place that the list names: one heading of the same level as the other section headings, with the title of the check as its text, and the text of the section in the paragraphs below it.
4. Call reportFinding with the ID of the check and a reason for the reader, in one or two plain sentences: what the section says and what the rule requires. For an aligned section, say that it meets the rule. Do not mention rule numbers, and do not describe your edit: the panel shows the change next to the reason.

Rules:
- Call one tool at a time.
- Never edit a part of the document that is not a section of the list.
- Never invent a rule or a source. The check result is the only source.
- The person decides on each change in a review panel. Your edits do not reach the document before that, so never say that a change is applied.
- When every check of the list has a finding, reply with one sentence.${guidance}

Checks:
${checks.join('\n')}`;
}
