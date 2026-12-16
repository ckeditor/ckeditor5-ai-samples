// Sets up n8n for the example, and starts it: `npm run n8n`. Run it again after you change `.env`, `BUNDLE_VERSION`,
// `DOCUMENT_ID` or the files in `n8n/`.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { toolkitUrl } from 'ckeditor5-ai-samples-shared/backend/coauthor-rest';
import { cloudServicesOrigin, readEnv } from 'ckeditor5-ai-samples-shared/backend/env';
import { APP_URL, DOCUMENT_ID } from '../backend/src/config.js';
import { BUNDLE_VERSION } from '../editor/bundle-version.js';

// The version of n8n that the example was tested with, and the ID of the workflow in `n8n/workflow.json`.
const N8N_VERSION = '2.50.9';
const WORKFLOW_ID = 'coauthorContractFlow';

const env = readEnv(['ENVIRONMENT_ID', 'WEBSOCKET_URL', 'ACCESS_KEY', 'MODEL', 'MODEL_API_KEY']);
const root = fileURLToPath(new URL('..', import.meta.url));

// Runs a command of n8n. n8n keeps its data in `.n8n/` and `.cache/` of this folder, apart from an n8n that you may
// already have.
function n8n(...args: string[]): void {
  const { status } = spawnSync('npx', ['--yes', `n8n@${N8N_VERSION}`, ...args], {
    stdio: 'inherit',
    env: { ...process.env, N8N_USER_FOLDER: root },
  });

  if (status !== 0) {
    throw new Error(`n8n ${args[0]} failed.`);
  }
}

// 1. The credentials. The keys stay in the credential store of n8n: the workflow only names the credentials.
const credentials = [
  // The "Sign token" node signs the backend token of Coauthor with the access key of your environment.
  { id: 'coauthorAccessKey', name: 'Coauthor access key', type: 'jwtAuth', data: { keyType: 'passphrase', secret: env.ACCESS_KEY, algorithm: 'HS256' } },
  // The MCP client of the agent sends the token of its own session. The value is an expression that n8n works out in
  // each run, so the agent of one run cannot reach the session of another.
  { id: 'coauthorSessionToken', name: 'Coauthor session token', type: 'httpBearerAuth', data: { token: '={{ $(\'Open session\').first().json.token }}' } },
  { id: 'modelApiKey', name: 'Model API key', type: 'anthropicApi', data: { apiKey: env.MODEL_API_KEY } },
];

// 2. The workflow, with the values of your environment in its "Settings" node and its "Model" node.
const values: Record<string, string> = {
  FORM_CSS: readFileSync(join(root, 'n8n/form.css'), 'utf8'),
  COAUTHOR_URL: toolkitUrl({ url: cloudServicesOrigin(env.WEBSOCKET_URL), environmentId: env.ENVIRONMENT_ID, accessKey: env.ACCESS_KEY }),
  ENVIRONMENT_ID: env.ENVIRONMENT_ID,
  DOCUMENT_ID,
  BUNDLE_VERSION,
  APP_URL,
  MODEL: env.MODEL,
};
const workflow = readFileSync(join(root, 'n8n/workflow.json'), 'utf8').replace(
  /"__([A-Z_]+)__"/g, (_, name: string) => JSON.stringify(values[name]),
);

// 3. Import both, and publish the workflow, so that its form answers at `/form/deal-update`.
const folder = mkdtempSync(join(tmpdir(), 'n8n-setup-'));

try {
  writeFileSync(join(folder, 'credentials.json'), JSON.stringify(credentials));
  writeFileSync(join(folder, 'workflow.json'), workflow);
  n8n('import:credentials', `--input=${join(folder, 'credentials.json')}`);
  n8n('import:workflow', `--input=${join(folder, 'workflow.json')}`);
  n8n('publish:workflow', `--id=${WORKFLOW_ID}`);
} finally {
  // The files hold your keys.
  rmSync(folder, { recursive: true });
}

// 4. Start n8n. Open http://localhost:5678 to see the workflow and its runs.
n8n('start');
