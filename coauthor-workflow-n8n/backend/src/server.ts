import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Express } from 'express';
import { serveExample } from 'ckeditor5-ai-samples-shared/backend/dev-server';
import { signEditorToken } from 'ckeditor5-ai-samples-shared/backend/editor-token';
import { readEnv } from 'ckeditor5-ai-samples-shared/backend/env';
import { createJsonApp, handleErrors, HttpError, parseBody } from 'ckeditor5-ai-samples-shared/backend/http';
import { addRtcRoutes, requireUser, type RtcUser } from 'ckeditor5-ai-samples-shared/backend/routes';
import { z } from 'zod';
import { BUNDLE_VERSION } from '../../editor/bundle-version.js';
import { DOCUMENT_ID, FORM_URL, N8N_URL } from './config.js';

// The people who can use the page. Open it as one of them with `?user=<id>`.
const USERS: RtcUser[] = [
  { id: 'alex', name: 'Alex Kim' },
  { id: 'sam', name: 'Sam Lee' },
];

export type PageConfig = {
  licenseKey: string;
  webSocketUrl: string;
  bundleVersion: string;
  documentId: string;
  formUrl: string;
  users: RtcUser[];
};

/**
 * The backend of the page. It has no agent and no model: the workflow in n8n runs them. The backend signs the token
 * of the editor, and keeps the reviews that the workflow asks for.
 */
export function createServerApp(
  pageConfig: PageConfig,
  signToken: (user: RtcUser) => Promise<string>,
  n8nUrl: string = N8N_URL,
): Express {
  const app = createJsonApp();

  // What the workflow sends when its suggestions are in the document. A call to `resumeUrl` continues the run of the
  // workflow that waits for the review, so the backend accepts only an address of n8n.
  const reviewRequestSchema = z.object({
    summary: z.string(),
    suggestions: z.number(),
    resumeUrl: z.string().startsWith(n8nUrl),
  });
  const waiting: z.output<typeof reviewRequestSchema>[] = [];

  addRtcRoutes(app, { pageConfig, users: pageConfig.users, signEditorToken: signToken });

  // The workflow calls this after it applied its suggestions. In your application, a reviewer gets a task here.
  app.post('/review-requests', (req, res) => {
    waiting.push(parseBody(reviewRequestSchema, req.body));
    res.status(204).end();
  });

  // The page asks every few seconds whether a review waits.
  app.get('/review-requests', (_req, res) => {
    res.json({ requests: waiting.map(({ summary, suggestions }) => ({ summary, suggestions })) });
  });

  // The reviewer is done. Every run of the workflow that waits continues, and learns who reviewed.
  app.post('/review-requests/done', async (req, res) => {
    const reviewedBy = requireUser(pageConfig.users, req.query.user).name;

    // A review leaves the list when n8n answered. A run that n8n no longer keeps answers with an error, and leaves too.
    while (waiting.length) {
      await fetch(waiting[0].resumeUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviewedBy }),
      }).catch(() => {
        throw new HttpError(502, 'n8n does not answer. Start it with "npm run n8n", then click again.');
      });
      waiting.shift();
    }

    res.status(204).end();
  });

  app.use(handleErrors);

  return app;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const env = readEnv(['LICENSE_KEY', 'ENVIRONMENT_ID', 'WEBSOCKET_URL', 'ACCESS_KEY']);
  const app = createServerApp(
    {
      licenseKey: env.LICENSE_KEY,
      webSocketUrl: env.WEBSOCKET_URL,
      bundleVersion: BUNDLE_VERSION,
      documentId: DOCUMENT_ID,
      formUrl: FORM_URL,
      users: USERS,
    },
    user => signEditorToken({ environmentId: env.ENVIRONMENT_ID, accessKey: env.ACCESS_KEY }, user),
  );

  // Serves the page in `frontend/` from the same port, so one command starts the page.
  await serveExample(app, new URL('../..', import.meta.url));
}
