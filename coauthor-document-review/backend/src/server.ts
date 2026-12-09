import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Express } from 'express';
import { CoauthorSnapshotSessions } from 'ckeditor5-ai-samples-shared/backend/coauthor-snapshot';
import { serveExample } from 'ckeditor5-ai-samples-shared/backend/dev-server';
import { cloudServicesOrigin, readEnv } from 'ckeditor5-ai-samples-shared/backend/env';
import { createJsonApp, handleErrors, parseBody } from 'ckeditor5-ai-samples-shared/backend/http';
import { createModel } from 'ckeditor5-ai-samples-shared/backend/model';
import { DEFAULT_CHECK_SERVICE_PORT, startCheckService } from '../../check-service/server.js';
import type { Checklist } from '../../checklist/types.js';
import { BUNDLE_VERSION } from '../../editor/bundle-version.js';
import { ChecklistReviewAgent } from './agent.js';
import { CheckServiceClient } from './check-service.js';
import { DocumentReviewer } from './review.js';
import { reviewRequestSchema, type ReviewEvent } from './types.js';

const DOCUMENT_TOOLS = [
  'getEditorGuidance',
  'readDocument',
  'searchDocument',
  'validateHtml',
  'editDocument',
  'rewriteBlocks',
  'insertBlocks',
] as const;

const ACTOR = { id: 'review-agent', name: 'Document review' };

export type PageConfig = {
  licenseKey: string;
  /** The name of the checklist, as the page shows it above the rules. */
  checklistName: string;
  rules: Array<{ id: string; title: string; text: string }>;
};

export function createReviewApp(reviewer: DocumentReviewer, pageConfig: PageConfig): Express {
  const app = createJsonApp();

  app.get('/config', (_req, res) => {
    res.json(pageConfig);
  });

  // A stand-in for the place where your rules live, such as a wiki. Each finding links to its rule here.
  app.get('/rules', (_req, res) => {
    const name = escapeHtml(pageConfig.checklistName);
    const rules = pageConfig.rules
      .map(rule => `<section id="${escapeHtml(rule.id)}"><h2>${escapeHtml(rule.title)}</h2><p>${escapeHtml(rule.text)}</p></section>`)
      .join('');

    res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${name}</title><style>
body { max-width: 640px; margin: 40px auto; padding: 0 20px; font: 16px/1.5 system-ui, sans-serif; color: #1f2933; }
section { padding: 4px 16px; border-left: 4px solid transparent; }
section:target { border-color: #f5b800; background: #fff8dc; }
h2 { font-size: 18px; margin-bottom: 4px; } p { margin-top: 0; }
</style></head><body><h1>${name}</h1>${rules}</body></html>`);
  });

  app.post('/reviews', async (req, res) => {
    const request = parseBody(reviewRequestSchema, req.body);
    const cancel = new AbortController();

    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.on('close', () => {
      if (!res.writableEnded) {
        cancel.abort();
      }
    });

    const send = (event: ReviewEvent) => {
      if (!res.writableEnded && !cancel.signal.aborted) {
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      }
    };

    try {
      await reviewer.run(request, send, cancel.signal);
    } catch (error) {
      send({ type: 'done', notChecked: [], error: error instanceof Error ? error.message : 'The review failed.' });
    }

    res.end();
  });

  app.use(handleErrors);

  return app;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, character => `&#${character.charCodeAt(0)};`);
}

async function main(): Promise<void> {
  const env = readEnv(['LICENSE_KEY', 'ENVIRONMENT_ID', 'WEBSOCKET_URL', 'ACCESS_KEY', 'MODEL', 'MODEL_API_KEY']);
  const checklist = JSON.parse(readFileSync(fileURLToPath(new URL('../../checklist/checklist.json', import.meta.url)), 'utf8')) as Checklist;
  const model = createModel(process.env.MODEL_PROVIDER || 'anthropic', env.MODEL, env.MODEL_API_KEY);

  let checkServiceUrl = process.env.CHECK_SERVICE_URL;

  if (!checkServiceUrl) {
    const checkServicePort = Number(process.env.CHECK_SERVICE_PORT ?? DEFAULT_CHECK_SERVICE_PORT);

    startCheckService(checkServicePort);
    checkServiceUrl = `http://127.0.0.1:${checkServicePort}/mcp`;
  }

  const sessions = new CoauthorSnapshotSessions({
    url: cloudServicesOrigin(env.WEBSOCKET_URL),
    environmentId: env.ENVIRONMENT_ID,
    accessKey: env.ACCESS_KEY,
    bundleVersion: BUNDLE_VERSION,
    actor: ACTOR,
    clientName: 'review-backend',
    toolNames: DOCUMENT_TOOLS,
  });
  const checkService = new CheckServiceClient(checkServiceUrl);
  const agent = new ChecklistReviewAgent(model, checklist);
  const reviewer = new DocumentReviewer({ checklist, sessions, checkService, agent });
  const app = createReviewApp(reviewer, {
    licenseKey: env.LICENSE_KEY,
    checklistName: checklist.name,
    rules: checklist.checks.map(({ id, title, rule }) => ({ id, title, text: rule.text })),
  });

  await serveExample(app, new URL('../..', import.meta.url));
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  await main();
}
