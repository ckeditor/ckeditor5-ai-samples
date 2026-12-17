import express, { type ErrorRequestHandler } from 'express';
import type { z } from 'zod';

export class HttpError extends Error {
  readonly status: number;
  readonly details: Record<string, unknown>;

  constructor(status: number, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function createJsonApp() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  return app;
}

export function parseBody<Schema extends z.ZodType>(schema: Schema, body: unknown): z.output<Schema> {
  const parsed = schema.safeParse(body);

  if (!parsed.success) {
    throw new HttpError(400, 'Invalid request', { issues: parsed.error.issues });
  }

  return parsed.data;
}

export const handleErrors: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message, ...error.details });
    return;
  }

  res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' });
};
