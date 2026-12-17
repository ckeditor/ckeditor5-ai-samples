import type { Server } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { logFlow } from 'ckeditor5-ai-samples-shared/backend/log';
import { serveMcpTools } from 'ckeditor5-ai-samples-shared/backend/mcp-server';
import { CheckTools } from './checker.js';

export const DEFAULT_CHECK_SERVICE_PORT = 3100;

export function startCheckService(port: number): Server {
  const app = express();
  const tools = new CheckTools();

  app.all('/mcp', serveMcpTools('check-service', tools));

  return app.listen(port, '127.0.0.1', () => {
    logFlow('Check service', { MCP: `http://127.0.0.1:${port}/mcp` });
  });
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  startCheckService(Number(process.env.CHECK_SERVICE_PORT ?? DEFAULT_CHECK_SERVICE_PORT));
}
