import type { Response } from 'express';
import type { ToolExecutionEndEvent } from './agent-log.js';

export type Step = { kind: 'open' | 'read' | 'check' | 'edit' | 'refusal' | 'done'; text: string; tag?: string };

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

export const COAUTHOR_WRITE_TOOLS: ReadonlySet<string> = new Set([
  'editDocument',
  'replaceBlocks',
  'rewriteBlocks',
  'insertBlocks',
  'removeBlocks',
  'moveBlocks',
]);

export type CoauthorToolCall = {
  toolName: string;
  input: Record<string, unknown>;
  write: boolean;
  refused: boolean;
  output: string;
};

export function readCoauthorToolCall({ toolCall, toolOutput }: ToolExecutionEndEvent): CoauthorToolCall {
  const output = toolOutput.type === 'tool-error' ? '' : (JSON.stringify(toolOutput.output) ?? '');
  const input = toolCall.input && typeof toolCall.input === 'object' ? (toolCall.input as Record<string, unknown>) : {};

  return {
    toolName: toolCall.toolName,
    input,
    write: COAUTHOR_WRITE_TOOLS.has(toolCall.toolName),
    refused: toolOutput.type === 'tool-error' || /"isError"\s*:\s*true|"accepted"\s*:\s*false/.test(output),
    output,
  };
}
