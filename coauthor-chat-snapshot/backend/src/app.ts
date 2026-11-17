import express, { type ErrorRequestHandler } from 'express';
import { chatRequestSchema, reviewSchema } from './types.js';
import { ChatError, type ChatService } from './chat.js';

/** What the page needs to start the editor. */
export type PageConfig = { licenseKey: string };

export function createApp(chat: ChatService, pageConfig: PageConfig) {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/config', (_req, res) => {
    res.json(pageConfig);
  });

  app.get('/conversations', (_req, res) => {
    res.json({ conversations: chat.listConversations() });
  });

  app.get('/conversations/:id', (req, res) => {
    res.json(chat.getConversation(req.params.id));
  });

  // The person's decisions on the changes of one reply, so the reply shows them when it is loaded again.
  app.put('/conversations/:id/turns/:turnId/review', (req, res) => {
    const parsed = reviewSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid request', issues: parsed.error.issues });
      return;
    }

    chat.saveReview(req.params.id, req.params.turnId, parsed.data.states);
    res.status(204).end();
  });

  app.post('/chat', async (req, res) => {
    const parsed = chatRequestSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid request', issues: parsed.error.issues });
      return;
    }

    res.json(await chat.sendMessage(parsed.data));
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
