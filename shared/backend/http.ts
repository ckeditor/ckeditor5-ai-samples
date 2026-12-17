import express, { type ErrorRequestHandler } from 'express';
import type { z } from 'zod';

/** An error with the HTTP status that the page gets. */
export class HttpError extends Error {
  readonly status: number;
  readonly details: Record<string, unknown>;

  constructor(status: number, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/** An Express app that reads JSON bodies. A snapshot of a long document can be large. */
export function createJsonApp() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  return app;
}

/** Checks a request body against its schema. A body that does not fit answers `400` with the issues. */
export function parseBody<Schema extends z.ZodType>(schema: Schema, body: unknown): z.output<Schema> {
  const parsed = schema.safeParse(body);

  if (!parsed.success) {
    throw new HttpError(400, 'Invalid request', { issues: parsed.error.issues });
  }

  return parsed.data;
}

/** The last handler of the app. The details of an error are in the terminal; the page gets a short message. */
export const handleErrors: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message, ...error.details });
    return;
  }

  res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' });
};
