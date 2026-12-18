import type { Step as AssistantStep } from 'ckeditor5-ai-samples-shared/backend/steps';

export type Step = AssistantStep & { call?: string };

export type ReviewComment = { text: string; comment: string; resolved: boolean };

export type WorkspaceDocument = { id: string; title: string; owner: string; html: string; comments: readonly ReviewComment[] };

export type Finding = { rule: string; quote: string; from: 'text' | 'comment' };

export type DocumentFindings = { documentId: string; title: string; findings: Finding[] };

export type Evidence = { documentId: string; quote: string; from: 'text' | 'comment' };

export type Convention = { rule: string; evidence: Evidence[] };

export type DocumentProgress = {
  status: 'working' | 'done' | 'error';
  findings: number;
  steps: Step[];
  summary: string;
  startedAt: number;
  finishedAt?: number;
};

export type JobState = {
  status: 'idle' | 'running' | 'done' | 'failed';
  startedAt: number | null;
  finishedAt: number | null;
  error?: string;
  documents: Record<string, DocumentProgress>;
  conventions: Convention[];
  writtenAt: number | null;
};
