import { createHmac } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { cloudServicesOrigin, readEnv } from '../backend/env.js';

/** One editor bundle: the file that sets the `CKEditorCS` global, and the version to upload it under. */
export type EditorBundle = {
  entryPoint: URL;
  bundleVersion: string;
  /** More editor configuration for Cloud Services, next to `cloudServices.bundleVersion`. */
  config?: Record<string, unknown>;
  /** Constants that the build puts into the bundle, as in esbuild's `define`. */
  define?: Record<string, string>;
};

/**
 * Builds each editor bundle and uploads it to your environment in Cloud Services, with `ENVIRONMENT_ID`,
 * `WEBSOCKET_URL` and `API_SECRET` from `.env`. A version that is uploaded already is skipped. Stops with exit code 1
 * if an upload fails.
 */
export async function uploadEditorBundles(bundles: readonly EditorBundle[]): Promise<void> {
  const { ENVIRONMENT_ID, WEBSOCKET_URL, API_SECRET } = readEnv(['ENVIRONMENT_ID', 'WEBSOCKET_URL', 'API_SECRET']);
  const url = new URL(`/api/v5/${ENVIRONMENT_ID}/editors`, cloudServicesOrigin(WEBSOCKET_URL));
  let failed = false;

  for (const { entryPoint, bundleVersion, config = {}, define } of bundles) {
    // 1. Build the editor as one file that sets the `CKEditorCS` global.
    const { outputFiles } = await build({
      entryPoints: [fileURLToPath(entryPoint)],
      ...(define ? { define } : {}),
      bundle: true,
      format: 'iife',
      minify: true,
      write: false,
    });

    // 2. Upload it. The API secret signs the request.
    const body = JSON.stringify({
      bundle: outputFiles[0].text,
      config: { ...config, cloudServices: { bundleVersion } },
    });
    const timestamp = Date.now();
    const signature = createHmac('sha256', API_SECRET).update(`POST${url.pathname}${timestamp}${body}`).digest('hex');

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CS-Timestamp': String(timestamp), 'X-CS-Signature': signature },
      body,
    });

    if (response.status === 201) {
      console.log(`Uploaded the editor bundle ${bundleVersion}.`);
    } else if (response.status === 409) {
      console.log(`The editor bundle ${bundleVersion} is already uploaded.`);
    } else {
      console.error(`The upload of ${bundleVersion} answered ${response.status}: ${await response.text()}`);
      failed = true;
    }
  }

  if (failed) process.exit(1);
}
