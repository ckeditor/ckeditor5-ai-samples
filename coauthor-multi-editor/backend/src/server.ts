import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Express } from 'express';
import { serveExample } from 'ckeditor5-ai-samples-shared/backend/dev-server';
import { signEditorToken } from 'ckeditor5-ai-samples-shared/backend/editor-token';
import { cloudServicesOrigin, readEnv } from 'ckeditor5-ai-samples-shared/backend/env';
import { createJsonApp, handleErrors, parseBody } from 'ckeditor5-ai-samples-shared/backend/http';
import { createModel } from 'ckeditor5-ai-samples-shared/backend/model';
import { addConversationRoutes, addRtcRoutes, requireUser } from 'ckeditor5-ai-samples-shared/backend/routes';
import { EDITORS } from '../../editor/editors.js';
import { MultiEditorAgent } from './agent.js';
import { MultiEditorChat } from './chat.js';
import { MultiEditorCoauthor } from './coauthor.js';
import { chatRequestSchema, type User } from './types.js';

export type PageConfig = {
  licenseKey: string;
  webSocketUrl: string;
  users: readonly User[];
};

const USERS: readonly User[] = [
  { id: 'alex', name: 'Alex Kim' },
  { id: 'sam', name: 'Sam Lee' },
  { id: 'robin', name: 'Robin Diaz' },
];

export function createServerApp(
  chat: MultiEditorChat,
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
  const coauthor = new MultiEditorCoauthor({
    url: cloudServicesOrigin(env.WEBSOCKET_URL),
    environmentId: env.ENVIRONMENT_ID,
    accessKey: env.ACCESS_KEY,
    editors: EDITORS,
  });
  const chat = new MultiEditorChat(coauthor, new MultiEditorAgent(model));
  const app = createServerApp(
    chat,
    { licenseKey: env.LICENSE_KEY, webSocketUrl: env.WEBSOCKET_URL, users: USERS },
    user => signEditorToken({ environmentId: env.ENVIRONMENT_ID, accessKey: env.ACCESS_KEY }, user),
  );

  await serveExample(app, new URL('../..', import.meta.url));
}
