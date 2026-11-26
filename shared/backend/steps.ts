import type { Response } from 'express';

/**
 * One step of a chat turn, shown in the assistant panel while the agent works.
 */
export type Step = { kind: 'open' | 'read' | 'check' | 'edit' | 'refusal' | 'done'; text: string; tag?: string };

/**
 * Streams agent steps to each user's open browser tabs over Server-Sent Events.
 */
export class StepStream {
  private readonly listeners = new Map<string, Set<Response>>();

  subscribe(userId: string, res: Response): void {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write(': connected\n\n');

    const set = this.listeners.get(userId) ?? new Set<Response>();

    set.add(res);
    this.listeners.set(userId, set);
    res.on('close', () => set.delete(res));
  }

  emit(userId: string, step: Step): void {
    for (const res of this.listeners.get(userId) ?? []) {
      res.write(`data: ${JSON.stringify(step)}\n\n`);
    }
  }
}

export function createStepStream(): StepStream {
  return new StepStream();
}
