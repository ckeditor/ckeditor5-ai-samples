import type { Response } from 'express';
import type { ToolExecutionEndEvent } from './agent-log.js';

/**
 * One step of a chat turn, shown in the assistant panel while the agent works.
 */
export type Step = { kind: 'open' | 'read' | 'check' | 'edit' | 'refusal' | 'done'; text: string; tag?: string };

/**
 * Streams agent steps to each user's open browser tabs over Server-Sent Events.
 */
export class StepStream {
  private readonly listeners = new Map<string, Set<Response>>();

  subscribe(userId: string, res: Response): void {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write(': connected\n\n');

    const set = this.listeners.get(userId) ?? new Set<Response>();

    set.add(res);
    this.listeners.set(userId, set);
    res.on('close', () => set.delete(res));
  }

  emit(userId: string, step: Step): void {
    for (const res of this.listeners.get(userId) ?? []) {
      res.write(`data: ${JSON.stringify(step)}\n\n`);
    }
  }
}

export function createStepStream(): StepStream {
  return new StepStream();
}

/** The Coauthor tools that write into the document. */
export const COAUTHOR_WRITE_TOOLS: ReadonlySet<string> = new Set([
  'editDocument', 'replaceBlocks', 'rewriteBlocks', 'insertBlocks', 'removeBlocks', 'moveBlocks',
]);

/** One tool call of an agent, as a sample needs it to show a step: what was called, with what, and how it ended. */
export type CoauthorToolCall = {
  toolName: string;
  input: Record<string, unknown>;
  /** The tool is one of `COAUTHOR_WRITE_TOOLS`. */
  write: boolean;
  /** The call failed, or Coauthor refused it (`isError: true`, or `accepted: false`). */
  refused: boolean;
  /** What the tool answered, as JSON text. */
  output: string;
};

/**
 * Reads the end of a tool call (`onToolExecutionEnd` of a `ToolLoopAgent`): whether the tool writes, and whether it was
 * refused. The sample turns it into the words of its own step.
 */
export function readCoauthorToolCall({ toolCall, toolOutput }: ToolExecutionEndEvent): CoauthorToolCall {
  const output = toolOutput.type === 'tool-error' ? '' : JSON.stringify(toolOutput.output) ?? '';
  const input = toolCall.input && typeof toolCall.input === 'object' ? toolCall.input as Record<string, unknown> : {};

  return {
    toolName: toolCall.toolName,
    input,
    write: COAUTHOR_WRITE_TOOLS.has(toolCall.toolName),
    refused: toolOutput.type === 'tool-error' || /"isError"\s*:\s*true|"accepted"\s*:\s*false/.test(output),
    output,
  };
}
