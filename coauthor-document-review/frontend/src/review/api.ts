import type { CollaborationData } from 'ckeditor5-ai-samples-shared/frontend/collaboration-data';
import type { Snapshot } from 'ckeditor5-ai-samples-shared/frontend/editing-toolkit';
import { postSse, requestJson } from 'ckeditor5-ai-samples-shared/frontend/request';

export type Severity = 'green' | 'yellow' | 'red';
export type Verdict = 'aligned' | 'deviation' | 'missing';

export type Source = {
  title: string;
  url: string;
  quote: string;
};

/** One check of the checklist, as the panel lists it before its finding arrives. */
export type PlannedCheck = {
  id: string;
  title: string;
  heading: string | null;
  anchor: string | null;
};

export type Finding = {
  checkId: string;
  title: string;
  verdict: Verdict;
  severity: Severity;
  rule: { id: string; text: string };
  rationale: string;
  sources: Source[];
  change: { html: string; before: string; after: string } | null;
};

export type ReviewEvent =
  | { type: 'started'; checks: PlannedCheck[] }
  | { type: 'checking'; checkId: string }
  | { type: 'finding'; finding: Finding }
  | { type: 'done'; notChecked: string[]; error?: string };

export type Rule = { id: string; title: string; text: string };

export function getPageConfig(): Promise<{ licenseKey: string; checklistName: string; rules: Rule[] }> {
  return requestJson('/config');
}

export function runReview(
  request: { snapshot: Snapshot; collaborationData: CollaborationData },
  onEvent: (event: ReviewEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  return postSse<ReviewEvent>('/reviews', request, onEvent, signal);
}
