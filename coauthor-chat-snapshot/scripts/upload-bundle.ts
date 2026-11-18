// Builds the editor bundle from `editor/bundle.ts` and uploads it to your environment in Cloud Services.
// Run it once: `npm run upload-bundle`. Run it again only after you change `BUNDLE_VERSION` in `editor/bundle-version.ts`.
import { uploadEditorBundles } from 'ckeditor5-ai-samples-shared/scripts/upload-bundle';
import { BUNDLE_VERSION } from '../editor/bundle-version.js';

await uploadEditorBundles([{ entryPoint: new URL('../editor/bundle.ts', import.meta.url), bundleVersion: BUNDLE_VERSION }]);
