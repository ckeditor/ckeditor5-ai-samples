import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express } from 'express';
import { CoauthorLiveSessions } from 'ckeditor5-ai-samples-shared/backend/coauthor-live';
import { serveExample } from 'ckeditor5-ai-samples-shared/backend/dev-server';
import { signEditorToken } from 'ckeditor5-ai-samples-shared/backend/editor-token';
import { cloudServicesOrigin, readEnv } from 'ckeditor5-ai-samples-shared/backend/env';
import { createJsonApp, handleErrors, parseBody } from 'ckeditor5-ai-samples-shared/backend/http';
import { createModel } from 'ckeditor5-ai-samples-shared/backend/model';
import { addRtcRoutes } from 'ckeditor5-ai-samples-shared/backend/routes';
import { StepStream } from 'ckeditor5-ai-samples-shared/backend/steps';
import { BUNDLE_VERSION } from '../../editor/bundle-version.js';
import { SectionScopedAgent } from './agent.js';
import { SectionChatService } from './chat.js';
import { SectionBoundaryChecker, type Section } from './sections.js';
import { chatRequestSchema } from './types.js';
import { USERS, type User } from './users.js';

export type ServerAppOptions = {
  chat: SectionChatService;
  steps: StepStream;
  pageConfig: Record<string, unknown>;
  signEditorToken: (user: User) => Promise<string>;
  tablesDir?: string;
};

export function createServerApp({ chat, steps, pageConfig, signEditorToken: signToken, tablesDir }: ServerAppOptions): Express {
  const app = createJsonApp();

  addRtcRoutes(app, { pageConfig, users: USERS, signEditorToken: signToken });

  app.get('/me', (req, res) => {
    res.json(chat.getAccess(req.query.user));
  });

  app.get('/steps', (req, res) => {
    steps.subscribe(chat.requireUser(req.query.user).id, res);
  });

  app.post('/chat', async (req, res) => {
    res.json(await chat.sendMessage(parseBody(chatRequestSchema, req.body)));
  });

  if (tablesDir) {
    app.use('/tables', express.static(tablesDir));
  }

  app.use(handleErrors);

  return app;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const env = readEnv(['LICENSE_KEY', 'ENVIRONMENT_ID', 'WEBSOCKET_URL', 'ACCESS_KEY', 'MODEL', 'MODEL_API_KEY']);
  const documentId = process.env.DOCUMENT_ID || 'coauthor-long-document-live-1';
  const exampleRoot = new URL('../..', import.meta.url);
  const projectPath = (path: string) => fileURLToPath(new URL(path, exampleRoot));

  const sections = JSON.parse(readFileSync(projectPath('document/sections.json'), 'utf8')) as Section[];
  const checker = new SectionBoundaryChecker(sections);
  const steps = new StepStream();
  const sessions = new CoauthorLiveSessions({
    url: cloudServicesOrigin(env.WEBSOCKET_URL),
    environmentId: env.ENVIRONMENT_ID,
    accessKey: env.ACCESS_KEY,
    documentId,
    bundleVersion: BUNDLE_VERSION,
  });
  const model = createModel(process.env.MODEL_PROVIDER || 'anthropic', env.MODEL, env.MODEL_API_KEY);
  const agent = new SectionScopedAgent(model);
  const chat = new SectionChatService({ sections: checker, sessions, agent, steps });

  const app = createServerApp({
    chat,
    steps,
    pageConfig: { licenseKey: env.LICENSE_KEY, webSocketUrl: env.WEBSOCKET_URL, bundleVersion: BUNDLE_VERSION, documentId, users: USERS },
    signEditorToken: user => signEditorToken({ environmentId: env.ENVIRONMENT_ID, accessKey: env.ACCESS_KEY }, user),
    tablesDir: projectPath('document/tables'),
  });

  await serveExample(app, exampleRoot);
}
