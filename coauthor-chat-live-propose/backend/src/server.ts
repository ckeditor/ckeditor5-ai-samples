import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Express } from 'express';
import { CoauthorSnapshotSessions } from 'ckeditor5-ai-samples-shared/backend/coauthor-snapshot';
import { serveExample } from 'ckeditor5-ai-samples-shared/backend/dev-server';
import { signEditorToken } from 'ckeditor5-ai-samples-shared/backend/editor-token';
import { cloudServicesOrigin, readEnv } from 'ckeditor5-ai-samples-shared/backend/env';
import { createJsonApp, handleErrors, parseBody } from 'ckeditor5-ai-samples-shared/backend/http';
import { createModel } from 'ckeditor5-ai-samples-shared/backend/model';
import { addConversationRoutes, addRtcRoutes, requireUser } from 'ckeditor5-ai-samples-shared/backend/routes';
import { BUNDLE_VERSION } from '../../editor/bundle-version.js';
import { PolicyChatAgent } from './agent.js';
import { ProposeChatService } from './chat.js';
import { chatRequestSchema, reviewSchema, type User } from './types.js';

const DOCUMENT_ID = 'coauthor-chat-live-propose-demo';

const USERS: User[] = [
  { id: 'alex', name: 'Alex Kim' },
  { id: 'sam', name: 'Sam Lee' },
  { id: 'robin', name: 'Robin Diaz' },
];

export type PageConfig = {
  licenseKey: string;
  webSocketUrl: string;
  bundleVersion: string;
  documentId: string;
  users: User[];
};

export function createServerApp(
  chat: ProposeChatService,
  pageConfig: PageConfig,
  signToken: (user: User) => Promise<string>,
): Express {
  const app = createJsonApp();

  addRtcRoutes(app, { pageConfig, users: pageConfig.users, signEditorToken: signToken });
  addConversationRoutes(app, {
    users: pageConfig.users,
    list: user => chat.listConversations(user),
    get: (id, user) => chat.getConversation(id, user),
  });

  app.put('/conversations/:id/turns/:turnId/review', (req, res) => {
    const user = requireUser(pageConfig.users, req.query.user);
    chat.saveReview(req.params.id, req.params.turnId, parseBody(reviewSchema, req.body).states, user);
    res.status(204).end();
  });

  app.post('/chat', async (req, res) => {
    const request = parseBody(chatRequestSchema, req.body);
    res.json(await chat.sendMessage(request, requireUser(pageConfig.users, request.userId)));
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
  const chat = new ProposeChatService(sessions, new PolicyChatAgent(model));
  const app = createServerApp(
    chat,
    { licenseKey: env.LICENSE_KEY, webSocketUrl: env.WEBSOCKET_URL, bundleVersion: BUNDLE_VERSION, documentId: DOCUMENT_ID, users: USERS },
    user => signEditorToken({ environmentId: env.ENVIRONMENT_ID, accessKey: env.ACCESS_KEY }, user),
  );

  await serveExample(app, new URL('../..', import.meta.url));
}
