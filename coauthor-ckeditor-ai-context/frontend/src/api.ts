import { requestJson } from 'ckeditor5-ai-samples-shared/frontend/request';
import type { PageConfig } from '../../backend/src/server.js';
import type { JobState } from '../../backend/src/types.js';

export type { PageConfig, User } from '../../backend/src/server.js';
export type { Convention, DocumentProgress, JobState, Step } from '../../backend/src/types.js';

export function getPageConfig(): Promise<PageConfig> {
  return requestJson('/config');
}

export function getJob(): Promise<JobState> {
  return requestJson('/job');
}

export async function runJob(): Promise<boolean> {
  const response = await fetch('/job/run', { method: 'POST' });

  if (response.status === 409) {
    return false;
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;

    throw new Error(body?.error ?? `The run did not start (HTTP ${response.status}).`);
  }

  return true;
}

export function listenToJob(onChange: (state: JobState) => void): void {
  new EventSource('/job/events').addEventListener('message', event => onChange(JSON.parse(event.data)));
}
