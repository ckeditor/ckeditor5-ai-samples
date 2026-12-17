import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Express } from 'express';
import { serveExample } from 'ckeditor5-ai-samples-shared/backend/dev-server';
import { signEditorToken } from 'ckeditor5-ai-samples-shared/backend/editor-token';
import { readEnv } from 'ckeditor5-ai-samples-shared/backend/env';
import { createJsonApp, handleErrors, HttpError, parseBody } from 'ckeditor5-ai-samples-shared/backend/http';
import { addRtcRoutes, requireUser, type RtcPageConfig, type RtcUser } from 'ckeditor5-ai-samples-shared/backend/routes';
import { z } from 'zod';
import { BUNDLE_VERSION } from '../../editor/bundle-version.js';
import { DOCUMENT_ID, formUrl, n8nUrl } from './config.js';

const USERS: RtcUser[] = [
  { id: 'alex', name: 'Alex Kim' },
  { id: 'sam', name: 'Sam Lee' },
];

export type PageConfig = RtcPageConfig & { formUrl: string };

export function createServerApp(
  pageConfig: PageConfig,
  signToken: (user: RtcUser) => Promise<string>,
  n8nBaseUrl: string = n8nUrl(),
): Express {
  const app = createJsonApp();
  const resumePrefix = `${n8nBaseUrl.replace(/\/$/, '')}/`;
  const reviewRequestSchema = z.object({
    summary: z.string(),
    suggestions: z.number().int().nonnegative(),
    resumeUrl: z.string().startsWith(resumePrefix),
  });
  const waiting: z.output<typeof reviewRequestSchema>[] = [];

  addRtcRoutes(app, { pageConfig, users: pageConfig.users, signEditorToken: signToken });

  app.post('/review-requests', (req, res) => {
    waiting.push(parseBody(reviewRequestSchema, req.body));
    res.status(204).end();
  });

  app.get('/review-requests', (_req, res) => {
    res.json({ requests: waiting.map(({ summary, suggestions }) => ({ summary, suggestions })) });
  });

  app.post('/review-requests/done', async (req, res) => {
    const reviewedBy = requireUser(pageConfig.users, req.query.user).name;
    const pending = waiting.splice(0);

    for (let i = 0; i < pending.length; i++) {
      let response: Response;

      try {
        response = await fetch(pending[i].resumeUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reviewedBy }),
        });
      } catch {
        waiting.unshift(...pending.slice(i));
        throw new HttpError(502, 'n8n does not answer. Start it with "npm run n8n", then click again.');
      }

      if (!response.ok) {
        console.warn(`n8n resume call failed (HTTP ${response.status}) for ${pending[i].resumeUrl}`);
      }
      await response.body?.cancel();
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
      formUrl: formUrl(),
      users: USERS,
    },
    user => signEditorToken({ environmentId: env.ENVIRONMENT_ID, accessKey: env.ACCESS_KEY }, user),
  );

  await serveExample(app, new URL('../..', import.meta.url));
}
