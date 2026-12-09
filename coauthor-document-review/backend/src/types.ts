import { collaborationDataSchema, snapshotSchema } from 'ckeditor5-ai-samples-shared/backend/snapshot';
import { z } from 'zod';
import type { CheckResult, Severity, Source, Verdict } from '../../checklist/types.js';

export const reviewRequestSchema = z.object({
  snapshot: snapshotSchema,
  collaborationData: collaborationDataSchema.default({ commentThreads: [], suggestions: [] }),
});

export type ReviewRequest = z.infer<typeof reviewRequestSchema>;

export type Finding = {
  checkId: string;
  title: string;
  verdict: Verdict;
  severity: Severity;
  rule: CheckResult['rule'];
  rationale: string;
  sources: Source[];
  change: { html: string; before: string; after: string } | null;
};

export type ReviewEvent =
  | { type: 'started'; checks: Array<{ id: string; title: string; heading: string | null; anchor: string | null }> }
  | { type: 'checking'; checkId: string }
  | { type: 'finding'; finding: Finding }
  | { type: 'done'; notChecked: string[]; error?: string };
