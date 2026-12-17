import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import type { Express } from 'express';
import { createServer as createViteServer } from 'vite';

const SHARED_ROOT = fileURLToPath(new URL('..', import.meta.url));

export async function serveExample(app: Express, exampleRoot: URL): Promise<void> {
  const server = createServer(app);
  const vite = await createViteServer({
    configFile: false,
    root: fileURLToPath(new URL('frontend', exampleRoot)),
    server: {
      middlewareMode: true,
      hmr: { server },
      fs: { allow: [fileURLToPath(exampleRoot), SHARED_ROOT] },
    },
    resolve: { dedupe: ['ckeditor5', 'ckeditor5-premium-features'] },
    appType: 'spa',
  });

  app.use(vite.middlewares);

  const port = Number(process.env.PORT ?? 3000);

  server.listen(port, '127.0.0.1', () => console.log(`Open http://localhost:${port}`));
}
