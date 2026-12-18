import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Express } from 'express';
import { CoauthorSnapshotSessions } from 'ckeditor5-ai-samples-shared/backend/coauthor-snapshot';
import { serveExample } from 'ckeditor5-ai-samples-shared/backend/dev-server';
import { cloudServicesOrigin, readEnv } from 'ckeditor5-ai-samples-shared/backend/env';
import { createJsonApp, handleErrors, parseBody } from 'ckeditor5-ai-samples-shared/backend/http';
import { createModel } from 'ckeditor5-ai-samples-shared/backend/model';
import { BUNDLE_VERSION } from '../../editor/bundle-version.js';
import { CatalogChatAgent } from './agent.js';
import { CatalogChatService } from './chat.js';
import { chatRequestSchema } from './types.js';

export type PageConfig = { licenseKey: string };

export function createServerApp(chat: CatalogChatService, pageConfig: PageConfig): Express {
  const app = createJsonApp();

  app.get('/config', (_req, res) => {
    res.json(pageConfig);
  });

  app.post('/chat', async (req, res) => {
    res.json(await chat.sendMessage(parseBody(chatRequestSchema, req.body)));
  });

  app.use(handleErrors);

  return app;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const env = readEnv(['LICENSE_KEY', 'ENVIRONMENT_ID', 'WEBSOCKET_URL', 'ACCESS_KEY', 'MODEL', 'MODEL_API_KEY']);
  const model = createModel(process.env.MODEL_PROVIDER || 'anthropic', env.MODEL, env.MODEL_API_KEY);
  const sessions = new CoauthorSnapshotSessions({
    url: cloudServicesOrigin(env.WEBSOCKET_URL),
    environmentId: env.ENVIRONMENT_ID,
    accessKey: env.ACCESS_KEY,
    bundleVersion: BUNDLE_VERSION,
  });
  const chat = new CatalogChatService(sessions, new CatalogChatAgent(model));

  await serveExample(createServerApp(chat, { licenseKey: env.LICENSE_KEY }), new URL('../..', import.meta.url));
}
