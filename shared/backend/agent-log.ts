import type { LanguageModel, ToolSet } from 'ai';
import { errorDetails, logFlow } from './log.js';

const LOGGED_RESULT_LENGTH = 600;

export function agentLogHooks() {
  return {
    onStepEnd: ({ stepNumber, text, finishReason }: StepEnd) => {
      if (text) logFlow(`Agent step ${stepNumber + 1} — model reply`, { Text: text, 'Stop reason': finishReason });
    },
    onToolExecutionStart: ({ toolCall }: { toolCall: ToolCall }) => {
      logFlow(`Tool call — ${toolCall.toolName}`, { Arguments: toolCall.input });
    },
    onToolExecutionEnd: ({ toolCall, toolOutput }: ToolExecutionEndEvent) => {
      const failed = toolOutput.type === 'tool-error';
      const details =
        'error' in toolOutput ? { Error: errorDetails(toolOutput.error) } : { Result: shorten(JSON.stringify(toolOutput.output)) };
      logFlow(`Tool ${failed ? 'failed' : 'result'} — ${toolCall.toolName}`, details, failed ? 'error' : 'info');
    },
  };
}

type StepEnd = { stepNumber: number; text: string; finishReason: string };
export type ToolCall = { toolName: string; input: unknown };
export type ToolOutput = { type: 'tool-error'; error: unknown } | { type: 'tool-result'; output: unknown };

export type ToolExecutionEndEvent = { toolCall: ToolCall; toolOutput: ToolOutput };

export function logAgentInput(model: LanguageModel, tools: ToolSet, details: Record<string, unknown> = {}): void {
  logFlow('Agent input', {
    Model: typeof model === 'string' ? model : model.modelId,
    ...details,
    'Available tools': Object.keys(tools).join(', '),
  });
}

function shorten(text: string): string {
  return text.length > LOGGED_RESULT_LENGTH ? `${text.slice(0, LOGGED_RESULT_LENGTH)}… (${text.length} characters)` : text;
}
