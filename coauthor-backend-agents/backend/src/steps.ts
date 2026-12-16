import type { Response } from 'express';
import type { ToolExecutionEndEvent } from 'ckeditor5-ai-samples-shared/backend/agent-log';
import { readCoauthorToolCall } from 'ckeditor5-ai-samples-shared/backend/steps';
import type { JobState, Step } from './types.js';

/**
 * The run of the job, sent to every open page as server-sent events. A page gets the whole run when it connects, and
 * again after each change.
 *
 * `StepStream` of `shared/` sends the steps of one person's chat turn. Here every page follows the same run, so the
 * stream sends the whole run to every page.
 */
export class JobEventStream {
  private readonly listeners = new Set<Response>();

  /** Keeps the response open, sends it `current`, and then each change. */
  subscribe(res: Response, current: JobState): void {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    this.send(res, current);
    this.listeners.add(res);
    res.on('close', () => this.listeners.delete(res));
  }

  emit(state: JobState): void {
    for (const res of this.listeners) {
      this.send(res, state);
    }
  }

  private send(res: Response, state: JobState): void {
    res.write(`data: ${JSON.stringify(state)}\n\n`);
  }
}

const WRITE_TOOLS: Record<string, string> = {
  editDocument: 'Changed text',
  replaceBlocks: 'Replaced a block',
  rewriteBlocks: 'Reworded blocks',
  insertBlocks: 'Added a block',
  removeBlocks: 'Removed a block',
  moveBlocks: 'Moved a block',
};

/**
 * One line of what the agent did through Coauthor, and the suggestions that it made. A write says whether the check of
 * the editor let it through ("checked") or refused it. The words differ from "accepted" and "rejected" on purpose,
 * because those are what a person does with a suggestion.
 *
 * In suggest mode with `applyOn: 'everyWrite'`, Coauthor answers a write that reached the document with how many
 * suggestions it made of it, such as "as 2 suggestions". A tool of your own, such as a lookup in your systems, shows as a
 * quiet step.
 */
export function describeToolCall(event: ToolExecutionEndEvent): { step: Step; suggestions: number } {
  const { toolName, input, write, refused, output } = readCoauthorToolCall(event);
  const call = `MCP tool: ${toolName}`;

  if (write) {
    const made = refused ? null : output.match(/as (\d+) suggestions?/);

    return {
      step: { kind: 'edit', text: WRITE_TOOLS[toolName], tag: refused ? 'refused' : 'checked', call },
      suggestions: made ? Number(made[1]) : 0,
    };
  }

  return { step: { kind: toolName === 'validateHtml' ? 'check' : 'read', text: readText(toolName, input), call }, suggestions: 0 };
}

function readText(toolName: string, input: Record<string, unknown>): string {
  switch (toolName) {
    case 'readDocument':
      return input.from ? 'Read a part of the document' : 'Read the document';
    case 'searchDocument':
      return `Searched for “${shorten(String(input.query ?? ''))}”`;
    case 'readComments':
      return 'Read the comments';
    case 'readSuggestions':
      return 'Read the suggestions';
    case 'getEditorGuidance':
      return 'Looked up what the editor supports';
    case 'validateHtml':
      return 'Checked markup against the editor';
    default:
      return `Called ${toolName}`;
  }
}

function shorten(text: string): string {
  return text.length > 40 ? `${text.slice(0, 39)}…` : text;
}
