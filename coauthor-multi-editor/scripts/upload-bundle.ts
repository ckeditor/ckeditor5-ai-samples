import { uploadEditorBundles } from 'ckeditor5-ai-samples-shared/scripts/upload-bundle';
import { EDITOR_CONFIGS, EDITORS } from '../editor/editors.js';

await uploadEditorBundles(
  EDITORS.map(({ id, bundleVersion }) => ({
    entryPoint: new URL('../editor/bundle.ts', import.meta.url),
    bundleVersion,
    config: EDITOR_CONFIGS[id],
    define: { EDITOR_ID: JSON.stringify(id) },
  })),
);
