import { requestJson } from 'ckeditor5-ai-samples-shared/frontend/request';
import type { PageConfig } from '../../backend/src/server.js';
import type { JobState } from '../../backend/src/types.js';

export type { PageConfig, User } from '../../backend/src/server.js';
export type { AgentProgress, JobState, Step } from '../../backend/src/types.js';

export function getPageConfig(): Promise<PageConfig> {
  return requestJson('/config');
}

export function getJob(): Promise<JobState> {
  return requestJson('/job');
}

/**
 * Starts a run of the job. In your application, a trigger in the backend starts it. A run that is under way already
 * stays as it is, and the answer is `false` (HTTP 409). Any other failure throws.
 */
export async function runJob(): Promise<boolean> {
  const response = await fetch('/job/run', { method: 'POST' });

  if (response.status === 409) {
    return false;
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: string } | null;

    throw new Error(body?.error ?? `The run did not start (HTTP ${response.status}).`);
  }

  return true;
}

/** Calls `onChange` with the whole run when the page connects, and after each change of it. */
export function listenToJob(onChange: (state: JobState) => void): void {
  new EventSource('/job/events').addEventListener('message', event => onChange(JSON.parse(event.data)));
}
