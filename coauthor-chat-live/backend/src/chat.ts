import { randomUUID } from 'node:crypto';
import type { ModelMessage } from 'ai';
import { createConversationStore, logTurn, toModelMessages } from 'ckeditor5-ai-samples-shared/backend/conversations';
import { errorDetails, logFlow } from 'ckeditor5-ai-samples-shared/backend/log';
import type { DocumentSession } from './coauthor.js';
import type { ChatRequest, ChatResponse, ConversationTurn, EditMode, User } from './types.js';

export type ChatDependencies = {
  openDocumentSession: (mode: EditMode, user: User) => Promise<DocumentSession>;
  runAgent: (request: ChatRequest, history: ModelMessage[], session: DocumentSession) => Promise<{ text: string }>;
};

const describeOutcome = (turn: ConversationTurn) => turn.edited ?
  `Edits made in the document${turn.mode === 'suggest' ? ', as suggestions' : ''}.` :
  'No document edits.';

export function createChat({ openDocumentSession, runAgent }: ChatDependencies) {
  const conversations = createConversationStore<ConversationTurn>();

  async function runTurn(request: ChatRequest, user: User, history: ModelMessage[]): Promise<ConversationTurn> {
    let edited = false;
    let processingError: string | undefined;

    const session = await openDocumentSession(request.mode, user);

    try {
      const result = await runAgent(request, history, session);

      try {
        ({ edited } = await session.finish());
        logFlow('Document edit result', { Edited: edited });
      } catch (error) {
        logFlow('Applying the edits failed', { Error: errorDetails(error) }, 'error');
        processingError = 'Applying the edits failed.';
      }

      return {
        id: randomUUID(),
        userMsg: request.userMsg,
        assistantMsg: result.text,
        mode: request.mode,
        edited,
        ...(processingError === undefined ? {} : { processingError }),
      };
    } finally {
      await session.close();
    }
  }

  return {
    async sendMessage(request: ChatRequest, user: User): Promise<ChatResponse> {
      const history = toModelMessages(conversations.turnsOf(request.conversationId, user.id), describeOutcome);
      const conversationId = request.conversationId ?? randomUUID();
      const turn = await logTurn(conversationId, () => runTurn(request, user, history), describeOutcome);

      conversations.add(conversationId, user.id, turn);

      return { conversationId, ...turn };
    },

    listConversations: (user: User) => conversations.list(user.id),

    getConversation: (id: string, user: User) => conversations.get(id, user.id),
  };
}

export type ChatService = ReturnType<typeof createChat>;
