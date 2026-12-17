import { uploadEditorBundles } from 'ckeditor5-ai-samples-shared/scripts/upload-bundle';
import { BUNDLE_VERSION } from '../editor/bundle-version.js';

await uploadEditorBundles([{ entryPoint: new URL('../editor/bundle.ts', import.meta.url), bundleVersion: BUNDLE_VERSION }]);
