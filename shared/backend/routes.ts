import type { Express } from 'express';
import { HttpError } from './http.js';

export type RtcUser = { id: string; name: string };

export type RtcPageConfig<U extends RtcUser = RtcUser> = {
  licenseKey: string;
  webSocketUrl: string;
  bundleVersion: string;
  documentId: string;
  users: U[];
};

export function requireUser<U extends RtcUser>(users: readonly U[], id: unknown): U {
  const user = typeof id === 'string' ? users.find(candidate => candidate.id === id) : undefined;

  if (!user) {
    throw new HttpError(400, 'Unknown user');
  }

  return user;
}

/**
 * Registers `/config` and `/token` routes used by real-time collaboration samples.
 */
export function addRtcRoutes<U extends RtcUser>(
  app: Express,
  options: {
    pageConfig: Record<string, unknown>;
    users: readonly U[];
    signEditorToken: (user: U) => Promise<string>;
  },
): void {
  app.get('/config', (_req, res) => {
    res.json(options.pageConfig);
  });

  app.get('/token', async (req, res) => {
    res.type('text/plain').send(await options.signEditorToken(requireUser(options.users, req.query.user)));
  });
}

/**
 * Registers `/conversations` and `/conversations/:id` routes scoped to the requesting user.
 */
export function addConversationRoutes<U extends RtcUser>(
  app: Express,
  options: {
    users: readonly U[];
    list: (user: U) => Array<{ id: string; title: string }>;
    get: (id: string, user: U) => { id: string; turns: unknown[] };
  },
): void {
  app.get('/conversations', (req, res) => {
    res.json({ conversations: options.list(requireUser(options.users, req.query.user)) });
  });

  app.get('/conversations/:id', (req, res) => {
    res.json(options.get(req.params.id, requireUser(options.users, req.query.user)));
  });
}
