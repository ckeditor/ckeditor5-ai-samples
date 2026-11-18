import { serveExample } from 'ckeditor5-ai-samples-shared/backend/dev-server';
import { cloudServicesOrigin, readEnv } from 'ckeditor5-ai-samples-shared/backend/env';
import { createModel } from 'ckeditor5-ai-samples-shared/backend/model';
import { BUNDLE_VERSION } from '../../editor/bundle-version.js';
import { runAgent } from './agent.js';
import { createApp } from './app.js';
import { createChat } from './chat.js';
import { createDocumentSessionOpener } from './coauthor.js';

const env = readEnv(['LICENSE_KEY', 'ENVIRONMENT_ID', 'WEBSOCKET_URL', 'ACCESS_KEY', 'MODEL', 'MODEL_API_KEY']);

const model = createModel(process.env.MODEL_PROVIDER || 'anthropic', env.MODEL, env.MODEL_API_KEY);
const chat = createChat({
  openDocumentSession: createDocumentSessionOpener({
    url: cloudServicesOrigin(env.WEBSOCKET_URL),
    environmentId: env.ENVIRONMENT_ID,
    accessKey: env.ACCESS_KEY,
    bundleVersion: BUNDLE_VERSION,
  }),
  runAgent: (request, history, session) => runAgent(model, request, history, session),
});

// Serves the page in `frontend/` from the same port, so one command starts the example.
await serveExample(createApp(chat, { licenseKey: env.LICENSE_KEY }), new URL('../..', import.meta.url));
