import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { callCloudServicesApi } from '../backend/cloud-services.js';
import { cloudServicesOrigin, readEnv } from '../backend/env.js';

export type EditorBundle = {
  entryPoint: URL;
  bundleVersion: string;
  config?: Record<string, unknown>;
  define?: Record<string, string>;
};

export async function uploadEditorBundles(bundles: readonly EditorBundle[]): Promise<void> {
  const { ENVIRONMENT_ID, WEBSOCKET_URL, API_SECRET } = readEnv(['ENVIRONMENT_ID', 'WEBSOCKET_URL', 'API_SECRET']);
  const api = { url: cloudServicesOrigin(WEBSOCKET_URL), environmentId: ENVIRONMENT_ID, apiSecret: API_SECRET };
  let failed = false;

  for (const { entryPoint, bundleVersion, config = {}, define } of bundles) {
    const { outputFiles } = await build({
      entryPoints: [fileURLToPath(entryPoint)],
      ...(define ? { define } : {}),
      bundle: true,
      format: 'iife',
      minify: true,
      write: false,
    });

    const response = await callCloudServicesApi(api, 'POST', '/editors', {
      bundle: outputFiles[0].text,
      config: { ...config, cloudServices: { bundleVersion } },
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
