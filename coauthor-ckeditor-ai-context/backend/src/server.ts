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
import { AGENT, ConventionsAgent, READ_TOOLS } from './agent.js';
import { DocumentStore } from './cloud-services.js';
import { ContextLibrary } from './context-library.js';
import { DRAFT, SOURCE_DOCUMENTS } from './documents.js';
import { ConventionsJob } from './job.js';
import { JobEventStream } from './steps.js';

export type User = RtcUser & { role: string };

export const USERS: readonly User[] = [
  { id: 'alex', name: 'Alex Kim', role: 'HR partner' },
  { id: 'maria', name: 'Maria Novak', role: 'HR lead' },
];

export const CONTEXT = {
  id: 'house-conventions',
  name: 'House conventions',
  description: 'The writing conventions of the company. Every text follows them.',
};

export const AI_PERMISSIONS = [`ai:contexts:${CONTEXT.id}`, 'ai:actions:*', 'ai:reviews:*', 'ai:models:agent'];

const AI_SERVICE_URL = 'https://ai.cke-cs.com/v1';

type DocumentLink = { id: string; title: string; owner: string };

export type PageConfig = {
  licenseKey: string;
  webSocketUrl: string;
  bundleVersion: string;
  aiServiceUrl?: string;
  contextId: string;
  users: readonly User[];
  sources: readonly DocumentLink[];
  draft: DocumentLink;
  agent: { id: string; name: string };
};

export type ServerAppOptions = {
  job: Pick<ConventionsJob, 'state' | 'busy' | 'run'>;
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
  const environment = { environmentId: env.ENVIRONMENT_ID, accessKey: env.ACCESS_KEY };

  const documentPrefix = process.env.DOCUMENT_PREFIX || 'coauthor-ckeditor-ai-context-1';
  const sources = SOURCE_DOCUMENTS.map(document => ({ ...document, id: `${documentPrefix}-${document.id}` }));
  const draft = { ...DRAFT, id: `${documentPrefix}-${DRAFT.id}` };

  const model = createModel(process.env.MODEL_PROVIDER || 'anthropic', env.MODEL, env.MODEL_API_KEY);
  const events = new JobEventStream();

  const store = new DocumentStore({
    url,
    ...environment,
    apiSecret: env.API_SECRET,
    bundleVersion: BUNDLE_VERSION,
    reviewer: { id: 'maria', name: 'Maria Novak' },
  });

  const library = new ContextLibrary({ serviceUrl: process.env.AI_SERVICE_URL || AI_SERVICE_URL, ...environment, context: CONTEXT });

  const sessions = new CoauthorLiveSessions({
    url,
    ...environment,
    documentIds: sources.map(document => document.id),
    bundleVersion: BUNDLE_VERSION,
    clientName: 'conventions-job',
    toolNames: READ_TOOLS,
  });

  await store.create([...sources, draft]);
  await library.write([]);

  const job = new ConventionsJob({
    documents: sources,
    sessions,
    agent: new ConventionsAgent(model),
    library,
    onChange: state => events.emit(state),
  });

  const app = createServerApp({
    job,
    events,
    pageConfig: {
      licenseKey: env.LICENSE_KEY,
      webSocketUrl: env.WEBSOCKET_URL,
      bundleVersion: BUNDLE_VERSION,
      ...(process.env.AI_SERVICE_URL ? { aiServiceUrl: process.env.AI_SERVICE_URL } : {}),
      contextId: CONTEXT.id,
      users: USERS,
      sources: sources.map(({ id, title, owner }) => ({ id, title, owner })),
      draft: { id: draft.id, title: draft.title, owner: draft.owner },
      agent: AGENT,
    },
    signEditorToken: user => signEditorToken(environment, user, AI_PERMISSIONS),
  });

  await serveExample(app, new URL('../..', import.meta.url));
}
