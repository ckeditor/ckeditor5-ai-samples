import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import type { Express } from 'express';
import { createServer as createViteServer } from 'vite';

// The folder of this package. The page of an example imports the chat and the styles from it.
const SHARED_ROOT = fileURLToPath(new URL('..', import.meta.url));

/**
 * Serves the page in `<example>/frontend/` from the same port as the backend, so one command starts the example, and
 * starts listening on `PORT` (3000 by default). In your application, the page and the backend can run apart.
 *
 * `exampleRoot` is the folder of the example, such as `new URL('../..', import.meta.url)` in `backend/src/server.ts`.
 */
export async function serveExample(app: Express, exampleRoot: URL): Promise<void> {
  const server = createServer(app);
  const vite = await createViteServer({
    configFile: false,
    root: fileURLToPath(new URL('frontend', exampleRoot)),
    server: {
      middlewareMode: true,
      // Page reloads go over the port of the page, so several examples can run at once.
      hmr: { server },
      // The page imports the plugin list from `editor/`, outside `frontend/`, and the chat from this package.
      fs: { allow: [fileURLToPath(exampleRoot), SHARED_ROOT] },
    },
    // One copy of CKEditor, also for the files of this package.
    resolve: { dedupe: ['ckeditor5', 'ckeditor5-premium-features'] },
    appType: 'spa',
  });

  app.use(vite.middlewares);

  const port = Number(process.env.PORT ?? 3000);

  server.listen(port, '127.0.0.1', () => console.log(`Open http://localhost:${port}`));
}
