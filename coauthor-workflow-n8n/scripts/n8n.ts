import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cloudServicesOrigin, readEnv, toolkitUrl } from 'ckeditor5-ai-samples-shared/backend/env';
import { appUrl, DOCUMENT_ID } from '../backend/src/config.js';
import { BUNDLE_VERSION } from '../editor/bundle-version.js';

const N8N_VERSION = '2.50.9';

const env = readEnv(['ENVIRONMENT_ID', 'WEBSOCKET_URL', 'ACCESS_KEY', 'MODEL', 'MODEL_API_KEY']);
const root = fileURLToPath(new URL('..', import.meta.url));

function n8n(...args: string[]): void {
  const { status, signal, error } = spawnSync('npx', ['--yes', `n8n@${N8N_VERSION}`, ...args], {
    stdio: 'inherit',
    env: { ...process.env, N8N_USER_FOLDER: root },
  });

  if (error) {
    throw error;
  }

  if (status !== 0 && signal !== 'SIGINT' && signal !== 'SIGTERM') {
    throw new Error(`n8n ${args[0]} failed.`);
  }
}

const credentials = [
  { id: 'coauthorAccessKey', name: 'Coauthor access key', type: 'jwtAuth', data: { keyType: 'passphrase', secret: env.ACCESS_KEY, algorithm: 'HS256' } },
  { id: 'coauthorSessionToken', name: 'Coauthor session token', type: 'httpBearerAuth', data: { token: '={{ $(\'Open session\').first().json.token }}' } },
  { id: 'modelApiKey', name: 'Model API key', type: 'anthropicApi', data: { apiKey: env.MODEL_API_KEY } },
];

const values: Record<string, string> = {
  FORM_CSS: readFileSync(join(root, 'n8n/form.css'), 'utf8'),
  COAUTHOR_URL: toolkitUrl({ url: cloudServicesOrigin(env.WEBSOCKET_URL), environmentId: env.ENVIRONMENT_ID }),
  ENVIRONMENT_ID: env.ENVIRONMENT_ID,
  DOCUMENT_ID,
  BUNDLE_VERSION,
  APP_URL: appUrl(),
  MODEL: env.MODEL,
};
const workflow = readFileSync(join(root, 'n8n/workflow.json'), 'utf8').replace(
  /"__([A-Z_]+)__"/g,
  (_, name: string) => {
    if (!(name in values)) {
      throw new Error(`Unknown placeholder "__${name}__" in n8n/workflow.json.`);
    }
    return JSON.stringify(values[name]);
  },
);
const workflowId: string = JSON.parse(workflow).id;

const folder = mkdtempSync(join(tmpdir(), 'n8n-setup-'));

try {
  writeFileSync(join(folder, 'credentials.json'), JSON.stringify(credentials));
  writeFileSync(join(folder, 'workflow.json'), workflow);
  n8n('import:credentials', `--input=${join(folder, 'credentials.json')}`);
  n8n('import:workflow', `--input=${join(folder, 'workflow.json')}`);
  n8n('publish:workflow', `--id=${workflowId}`);
} finally {
  rmSync(folder, { recursive: true, force: true });
}

n8n('start');
