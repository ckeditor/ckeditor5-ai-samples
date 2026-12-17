import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Express } from 'express';
import { CoauthorLiveSessions } from 'ckeditor5-ai-samples-shared/backend/coauthor-live';
import { serveExample } from 'ckeditor5-ai-samples-shared/backend/dev-server';
import { signEditorToken } from 'ckeditor5-ai-samples-shared/backend/editor-token';
import { cloudServicesOrigin, readEnv } from 'ckeditor5-ai-samples-shared/backend/env';
import { createJsonApp, handleErrors } from 'ckeditor5-ai-samples-shared/backend/http';
import { errorDetails, logFlow } from 'ckeditor5-ai-samples-shared/backend/log';
import { createModel } from 'ckeditor5-ai-samples-shared/backend/model';
import { addRtcRoutes, type RtcUser } from 'ckeditor5-ai-samples-shared/backend/routes';
import { BUNDLE_VERSION } from '../../editor/bundle-version.js';
import { AGENTS, PolicyAgent } from './agent.js';
import { PolicyStore } from './cloud-services.js';
import { DOCUMENTS } from './documents.js';
import { PolicyJob } from './job.js';
import { JobEventStream } from './steps.js';

export type User = RtcUser & { role: string };

export const USERS: readonly User[] = [
  { id: 'maria', name: 'Maria Novak', role: 'HR lead' },
  { id: 'alex', name: 'Alex Kim', role: 'HR partner' },
];

export type PageConfig = {
  licenseKey: string;
  webSocketUrl: string;
  bundleVersion: string;
  users: readonly User[];
  documents: ReadonlyArray<{ id: string; title: string; owner: string }>;
  agents: ReadonlyArray<{ id: string; name: string }>;
};

export type ServerAppOptions = {
  job: Pick<PolicyJob, 'state' | 'busy' | 'run'>;
  events: Pick<JobEventStream, 'subscribe'>;
  pageConfig: PageConfig;
  signEditorToken: (user: User) => Promise<string>;
};

export function createServerApp({ job, events, pageConfig, signEditorToken: signToken }: ServerAppOptions): Express {
  const app = createJsonApp();

  addRtcRoutes(app, { pageConfig, users: pageConfig.users, signEditorToken: signToken });

  app.get('/job', (_req, res) => {
    res.json(job.state);
  });

  app.get('/job/events', (_req, res) => {
    events.subscribe(res, job.state);
  });

  app.post('/job/run', (_req, res) => {
    const started = !job.busy;

    if (started) job.run().catch(error => logFlow('The job failed', { Error: errorDetails(error) }, 'error'));

    res.status(started ? 202 : 409).json({ started });
  });

  app.use(handleErrors);

  return app;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const env = readEnv(['LICENSE_KEY', 'ENVIRONMENT_ID', 'WEBSOCKET_URL', 'ACCESS_KEY', 'API_SECRET', 'MODEL', 'MODEL_API_KEY']);
  const url = cloudServicesOrigin(env.WEBSOCKET_URL);

  const documentPrefix = process.env.DOCUMENT_PREFIX || 'coauthor-backend-agents-1';
  const documents = DOCUMENTS.map(document => ({ ...document, id: `${documentPrefix}-${document.id}` }));

  const model = createModel(process.env.MODEL_PROVIDER || 'anthropic', env.MODEL, env.MODEL_API_KEY);
  const store = new PolicyStore({ url, environmentId: env.ENVIRONMENT_ID, apiSecret: env.API_SECRET, bundleVersion: BUNDLE_VERSION });
  const events = new JobEventStream();

  const sessions = new CoauthorLiveSessions({
    url,
    environmentId: env.ENVIRONMENT_ID,
    accessKey: env.ACCESS_KEY,
    documentIds: documents.map(document => document.id),
    bundleVersion: BUNDLE_VERSION,
    clientName: 'policy-job',
    applyOn: 'everyWrite',
  });

  await store.reset(documents);

  const job = new PolicyJob({
    documents,
    agents: AGENTS,
    store,
    sessions,
    agent: new PolicyAgent(model),
    onChange: state => events.emit(state),
    startsFresh: true,
  });

  const app = createServerApp({
    job,
    events,
    pageConfig: {
      licenseKey: env.LICENSE_KEY,
      webSocketUrl: env.WEBSOCKET_URL,
      bundleVersion: BUNDLE_VERSION,
      users: USERS,
      documents: documents.map(({ id, title, owner }) => ({ id, title, owner })),
      agents: AGENTS.map(({ id, name }) => ({ id, name })),
    },
    signEditorToken: user => signEditorToken({ environmentId: env.ENVIRONMENT_ID, accessKey: env.ACCESS_KEY }, user),
  });

  await serveExample(app, new URL('../..', import.meta.url));
}
