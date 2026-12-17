import { serveExample } from 'ckeditor5-ai-samples-shared/backend/dev-server';
import { signEditorToken } from 'ckeditor5-ai-samples-shared/backend/editor-token';
import { cloudServicesOrigin, readEnv } from 'ckeditor5-ai-samples-shared/backend/env';
import { createModel } from 'ckeditor5-ai-samples-shared/backend/model';
import { BUNDLE_VERSION } from '../../editor/bundle-version.js';
import { runAgent } from './agent.js';
import { createApp } from './app.js';
import { createChat } from './chat.js';
import { createDocumentSessionOpener } from './coauthor.js';

const DOCUMENT_ID = 'coauthor-chat-live-demo';

const USERS = [
  { id: 'alex', name: 'Alex Kim' },
  { id: 'sam', name: 'Sam Lee' },
  { id: 'robin', name: 'Robin Diaz' },
];

const env = readEnv(['LICENSE_KEY', 'ENVIRONMENT_ID', 'WEBSOCKET_URL', 'ACCESS_KEY', 'MODEL', 'MODEL_API_KEY']);

const model = createModel(process.env.MODEL_PROVIDER || 'anthropic', env.MODEL, env.MODEL_API_KEY);
const chat = createChat({
  openDocumentSession: createDocumentSessionOpener({
    url: cloudServicesOrigin(env.WEBSOCKET_URL),
    environmentId: env.ENVIRONMENT_ID,
    accessKey: env.ACCESS_KEY,
    documentId: DOCUMENT_ID,
  }),
  runAgent: (request, history, session) => runAgent(model, request, history, session),
});
const app = createApp(
  chat,
  { licenseKey: env.LICENSE_KEY, webSocketUrl: env.WEBSOCKET_URL, bundleVersion: BUNDLE_VERSION, documentId: DOCUMENT_ID, users: USERS },
  user => signEditorToken({ environmentId: env.ENVIRONMENT_ID, accessKey: env.ACCESS_KEY }, user),
);

await serveExample(app, new URL('../..', import.meta.url));
