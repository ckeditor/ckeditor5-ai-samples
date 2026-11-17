import express, { type ErrorRequestHandler } from 'express';
import { chatRequestSchema, type User } from './types.js';
import { ChatError, type ChatService } from './chat.js';

/** What the page needs to start the editor. */
export type PageConfig = {
  licenseKey: string;
  webSocketUrl: string;
  bundleVersion: string;
  documentId: string;
  users: User[];
};

export function createApp(chat: ChatService, pageConfig: PageConfig, signEditorToken: (user: User) => Promise<string>) {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // The example trusts the person that the page names. Your application takes them from its sign-in.
  function findUser(id: unknown): User {
    const user = pageConfig.users.find(user => user.id === id);
    if (!user) throw new ChatError(400, 'Unknown user');
    return user;
  }

  app.get('/config', (_req, res) => {
    res.json(pageConfig);
  });

  // The editor asks for its token here, as plain text. The token names the person, who becomes a user of the document.
  app.get('/token', async (req, res) => {
    res.type('text/plain').send(await signEditorToken(findUser(req.query.user)));
  });

  app.get('/conversations', (req, res) => {
    res.json({ conversations: chat.listConversations(findUser(req.query.user)) });
  });

  app.get('/conversations/:id', (req, res) => {
    res.json(chat.getConversation(req.params.id, findUser(req.query.user)));
  });

  app.post('/chat', async (req, res) => {
    const parsed = chatRequestSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid request', issues: parsed.error.issues });
      return;
    }

    res.json(await chat.sendMessage(parsed.data, findUser(parsed.data.userId)));
  });
  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof ChatError) {
      res.status(error.status).json({ error: error.message });
      return;
    }

    // The details are in the terminal; the page gets a short message.
    res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' });
  };
  app.use(onError);
  return app;
}
