import { createJsonApp, handleErrors, HttpError, parseBody } from 'ckeditor5-ai-samples-shared/backend/http';
import type { ChatService } from './chat.js';
import { chatRequestSchema, type User } from './types.js';

/** What the page needs to start the editor. */
export type PageConfig = {
  licenseKey: string;
  webSocketUrl: string;
  bundleVersion: string;
  documentId: string;
  users: User[];
};

export function createApp(chat: ChatService, pageConfig: PageConfig, signEditorToken: (user: User) => Promise<string>) {
  const app = createJsonApp();

  // The example trusts the person that the page names. Your application takes them from its sign-in.
  function findUser(id: unknown): User {
    const user = pageConfig.users.find(user => user.id === id);
    if (!user) throw new HttpError(400, 'Unknown user');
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
    const request = parseBody(chatRequestSchema, req.body);

    res.json(await chat.sendMessage(request, findUser(request.userId)));
  });

  app.use(handleErrors);

  return app;
}
