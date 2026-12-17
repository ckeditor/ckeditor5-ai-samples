import type { Step as AssistantStep } from 'ckeditor5-ai-samples-shared/backend/steps';

export type Step = AssistantStep & { call?: string };

export type PolicyDocument = { id: string; title: string; owner: string; html: string };

export type AgentDefinition = { id: string; name: string; instructions: string };

export type AgentProgress = {
  status: 'working' | 'done' | 'error';
  suggestions: number;
  steps: Step[];
  summary: string;
  startedAt: number;
  finishedAt?: number;
};

export type JobState = {
  status: 'idle' | 'preparing' | 'running' | 'done' | 'failed';
  startedAt: number | null;
  finishedAt: number | null;
  error?: string;
  documents: Record<string, Record<string, AgentProgress>>;
};
