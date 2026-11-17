import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { BUNDLE_VERSION } from '../../editor/bundle-version.js';
import { createModel, runAgent } from './agent.js';
import { createApp } from './app.js';
import { createChat } from './chat.js';
import { createDocumentSessionOpener } from './coauthor.js';
import { cloudServicesOrigin, readEnv } from './config.js';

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
const app = createApp(chat, { licenseKey: env.LICENSE_KEY });

// Serves the page in `frontend/` from the same port, so one command starts the example. In your application, the page
// and the backend can run apart.
const vite = await createViteServer({
  configFile: false,
  root: fileURLToPath(new URL('../../frontend', import.meta.url)),
  // The page imports the plugin list from `editor/`, outside `frontend/`.
  server: { middlewareMode: true, fs: { allow: [fileURLToPath(new URL('../..', import.meta.url))] } },
  appType: 'spa',
});

app.use(vite.middlewares);

const port = Number(process.env.PORT ?? 3000);

app.listen(port, '127.0.0.1', () => console.log(`Open http://localhost:${port}`));
