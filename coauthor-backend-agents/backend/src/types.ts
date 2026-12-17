import type { Step as AssistantStep } from 'ckeditor5-ai-samples-shared/backend/steps';

/**
 * One step of an agent, as the Automations page shows it under the agent's result. It is the step of the assistant panel
 * of `shared/`, with `call`: the call to Coauthor behind the step, which shows when the person points at it.
 *
 * `kind` sets the look: `open`, `read` and `check` are quiet, `edit` is the agent's write. `tag` is a short label next to
 * the text, such as `checked` or `refused`.
 */
export type Step = AssistantStep & { call?: string };

/** A policy of the example. `id` is also the ID of the document in Cloud Services, and the channel of the editor. */
export type PolicyDocument = { id: string; title: string; owner: string; html: string };

/** An agent of the job. `id` and `name` are the actor of its Coauthor sessions, so its suggestions carry its name. */
export type AgentDefinition = { id: string; name: string; instructions: string };

/** What one agent did on one policy, as the Automations page shows it. */
export type AgentProgress = {
  status: 'working' | 'done' | 'error';
  /** The suggestions that Coauthor made of the agent's writes, as many as the sidebar of the policy shows. */
  suggestions: number;
  steps: Step[];
  /** The agent's last answer, or the error. */
  summary: string;
  startedAt: number;
  finishedAt?: number;
};

/** The run of the job: per policy, the progress of each agent on it, by the IDs of the policy and of the agent. */
export type JobState = {
  /** `failed`: the run could not start, for example when Cloud Services refused to create the policies. */
  status: 'idle' | 'preparing' | 'running' | 'done' | 'failed';
  startedAt: number | null;
  finishedAt: number | null;
  /** Why the run could not start, when `status` is `failed`. */
  error?: string;
  documents: Record<string, Record<string, AgentProgress>>;
};
