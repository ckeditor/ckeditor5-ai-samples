import { createJsonApp, handleErrors, parseBody } from 'ckeditor5-ai-samples-shared/backend/http';
import type { ChatService } from './chat.js';
import { chatRequestSchema, reviewSchema } from './types.js';

/** What the page needs to start the editor. */
export type PageConfig = { licenseKey: string };

export function createApp(chat: ChatService, pageConfig: PageConfig) {
  const app = createJsonApp();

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
    chat.saveReview(req.params.id, req.params.turnId, parseBody(reviewSchema, req.body).states);
    res.status(204).end();
  });

  app.post('/chat', async (req, res) => {
    res.json(await chat.sendMessage(parseBody(chatRequestSchema, req.body)));
  });

  app.use(handleErrors);

  return app;
}
