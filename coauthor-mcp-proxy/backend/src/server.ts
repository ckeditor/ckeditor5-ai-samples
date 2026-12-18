import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { serveExample } from 'ckeditor5-ai-samples-shared/backend/dev-server';
import { cloudServicesOrigin, readEnv } from 'ckeditor5-ai-samples-shared/backend/env';
import { createJsonApp, handleErrors } from 'ckeditor5-ai-samples-shared/backend/http';
import { serveMcpTools } from 'ckeditor5-ai-samples-shared/backend/mcp-server';
import { addSectionRoutes } from 'ckeditor5-ai-samples-shared/backend/section-routes';
import { SectionStore } from 'ckeditor5-ai-samples-shared/backend/section-store';
import { buildReviewCard } from '../../card/build.js';
import { BUNDLE_VERSION } from '../../editor/bundle-version.js';
import { AGENT, PERSON, REPORT_NAME, SECTIONS, USERS } from '../../fixtures/report.js';
import { CoauthorSessions } from './coauthor.js';
import { ForwardedTools } from './forward.js';
import { ReportMcp } from './mcp.js';
import { SectionTools } from './tools.js';

const env = readEnv(['LICENSE_KEY', 'ENVIRONMENT_ID', 'WEBSOCKET_URL', 'ACCESS_KEY']);
const exampleRoot = new URL('../..', import.meta.url);
const pageUrl = `http://localhost:${process.env.PORT ?? 3000}`;
const mcpUrl = `${pageUrl}/mcp`;

const store = new SectionStore(SECTIONS);
const sessions = new CoauthorSessions({
  url: cloudServicesOrigin(env.WEBSOCKET_URL),
  environmentId: env.ENVIRONMENT_ID,
  accessKey: env.ACCESS_KEY,
  bundleVersion: BUNDLE_VERSION,
  agent: AGENT,
  users: USERS,
});

const sectionTools = new SectionTools({
  reportName: REPORT_NAME,
  store,
  sessions,
  agent: AGENT,
  pageUrl,
  cardHtml: await buildReviewCard(),
});
const documentTools = await ForwardedTools.create(sessions, SECTIONS[0]);
const mcp = new ReportMcp(sectionTools, documentTools);

const app = express();

app.all('/mcp', serveMcpTools('report-app', mcp));

const page = createJsonApp();

addSectionRoutes(page, store, { licenseKey: env.LICENSE_KEY, reportName: REPORT_NAME, me: PERSON, users: USERS });
page.use(handleErrors);
app.use(page);

writeFileSync(
  fileURLToPath(new URL('.mcp.json', exampleRoot)),
  `${JSON.stringify({ mcpServers: { 'report-app': { type: 'http', url: mcpUrl } } }, null, 2)}\n`,
);

console.log(`MCP server of the report: ${mcpUrl} (${mcp.tools.length} tools). Wrote .mcp.json for Claude Code.`);

await serveExample(app, exampleRoot);
