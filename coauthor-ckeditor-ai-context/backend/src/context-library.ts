import { signAiToken } from 'ckeditor5-ai-samples-shared/backend/editor-token';
import { logFlow } from 'ckeditor5-ai-samples-shared/backend/log';

export type ContextLibraryConfig = {
  serviceUrl: string;
  environmentId: string;
  accessKey: string;
  context: { id: string; name: string; description: string };
};

type ContextItem = { type: 'prompt' | 'file'; id: string };

const ADMIN = { id: 'conventions-job', name: 'Conventions job' };

export class ContextLibrary {
  private readonly serviceUrl: string;
  private readonly environment: { environmentId: string; accessKey: string };
  private readonly context: { id: string; name: string; description: string };

  constructor({ serviceUrl, context, ...environment }: ContextLibraryConfig) {
    this.serviceUrl = serviceUrl;
    this.environment = environment;
    this.context = context;
  }

  async write(prompts: readonly string[]): Promise<void> {
    const path = `/admin/contexts/${encodeURIComponent(this.context.id)}`;
    const current = await this.call('GET', path);

    if (current.status === 404) {
      await this.call('POST', '/admin/contexts', this.context);
    } else {
      const { items } = (await current.json()) as { items: ContextItem[] };

      for (const item of items.filter(candidate => candidate.type === 'prompt')) {
        await this.call('DELETE', `${path}/prompts/${item.id}`);
      }
    }

    for (const content of prompts) {
      await this.call('POST', `${path}/prompts`, { content });
    }

    logFlow('Context written to the context library of CKEditor AI', { Context: this.context.id, Prompts: prompts.length });
  }

  private async call(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<Response> {
    const token = await signAiToken(this.environment, ADMIN, ['ai:admin']);
    const response = await fetch(`${this.serviceUrl}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

    if (!response.ok && !(method === 'GET' && response.status === 404)) {
      throw new Error(`CKEditor AI ${method} ${path} failed (HTTP ${response.status}): ${await response.text()}`);
    }

    return response;
  }
}
