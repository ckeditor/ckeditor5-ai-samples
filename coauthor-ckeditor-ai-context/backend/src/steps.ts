import type { Response } from 'express';
import type { ToolExecutionEndEvent } from 'ckeditor5-ai-samples-shared/backend/agent-log';
import { readCoauthorToolCall } from 'ckeditor5-ai-samples-shared/backend/steps';
import type { JobState, Step } from './types.js';

export class JobEventStream {
  private readonly listeners = new Set<Response>();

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

export function describeToolCall(event: ToolExecutionEndEvent): Step {
  const { toolName, input } = readCoauthorToolCall(event);

  return { kind: 'read', text: readText(toolName, input), call: `MCP tool: ${toolName}` };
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
    default:
      return `Called ${toolName}`;
  }
}

function shorten(text: string): string {
  return text.length > 40 ? `${text.slice(0, 39)}…` : text;
}
