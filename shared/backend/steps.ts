import type { Response } from 'express';

/**
 * One step of a chat turn, as the assistant panel shows it under the person's message while the agent works.
 *
 * `kind` sets the look: `open`, `read` and `check` are quiet, `edit` and `done` are the agent's work, `refusal` is red.
 * `tag` is a short label next to the text, such as `checked` or `refused`.
 */
export type Step = { kind: 'open' | 'read' | 'check' | 'edit' | 'refusal' | 'done'; text: string; tag?: string };

/**
 * The steps of the chat turns, sent to the page of each person as server-sent events. The sample decides what a step
 * is: it calls `emit()` from the callbacks of its agent and from its own turn.
 *
 * ```ts
 * const steps = createStepStream();
 *
 * app.get('/steps', (req, res) => steps.subscribe(userId, res));
 * steps.emit(userId, { kind: 'read', text: 'Read the document' });
 * ```
 *
 * The page listens with `listenToSteps()` of `frontend/assistant.ts`.
 */
export function createStepStream() {
  const listeners = new Map<string, Set<Response>>();

  return {
    /** Keeps the response open, and sends it each step of the person's turns. */
    subscribe(userId: string, res: Response): void {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write(': connected\n\n');

      const set = listeners.get(userId) ?? new Set();

      set.add(res);
      listeners.set(userId, set);
      res.on('close', () => set.delete(res));
    },

    emit(userId: string, step: Step): void {
      for (const res of listeners.get(userId) ?? []) {
        res.write(`data: ${JSON.stringify(step)}\n\n`);
      }
    },
  };
}

export type StepStream = ReturnType<typeof createStepStream>;
