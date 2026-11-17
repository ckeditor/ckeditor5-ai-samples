// Builds the editor bundle from `editor/bundle.ts` and uploads it to your environment in Cloud Services.
// Run it once: `npm run upload-bundle`. Run it again only after you change `BUNDLE_VERSION` in `editor/bundle-version.ts`.
import { createHmac } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { BUNDLE_VERSION } from '../editor/bundle-version.js';
import { cloudServicesOrigin, readEnv } from '../backend/src/config.js';

const { ENVIRONMENT_ID, WEBSOCKET_URL, API_SECRET } = readEnv(['ENVIRONMENT_ID', 'WEBSOCKET_URL', 'API_SECRET']);

// 1. Build the editor as one file that sets the `CKEditorCS` global.
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('../editor/bundle.ts', import.meta.url))],
  bundle: true,
  format: 'iife',
  minify: true,
  write: false,
});

// 2. Upload it. The API secret signs the request.
const url = new URL(`/api/v5/${ENVIRONMENT_ID}/editors`, cloudServicesOrigin(WEBSOCKET_URL));
const body = JSON.stringify({
  bundle: outputFiles[0].text,
  config: { cloudServices: { bundleVersion: BUNDLE_VERSION } },
});
const timestamp = Date.now();
const signature = createHmac('sha256', API_SECRET).update(`POST${url.pathname}${timestamp}${body}`).digest('hex');

const response = await fetch(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-CS-Timestamp': String(timestamp), 'X-CS-Signature': signature },
  body,
});

if (response.status === 201) {
  console.log(`Uploaded the editor bundle ${BUNDLE_VERSION}.`);
} else if (response.status === 409) {
  console.log(`The editor bundle ${BUNDLE_VERSION} is already uploaded.`);
} else {
  console.error(`The upload answered ${response.status}: ${await response.text()}`);
  process.exit(1);
}
