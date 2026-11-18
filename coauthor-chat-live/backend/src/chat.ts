import { randomUUID } from 'node:crypto';
import type { ModelMessage } from 'ai';
import { createConversationStore, logTurn, toModelMessages } from 'ckeditor5-ai-samples-shared/backend/conversations';
import { errorDetails, logFlow } from 'ckeditor5-ai-samples-shared/backend/log';
import type { DocumentSession } from './coauthor.js';
import type { ChatRequest, ChatResponse, ConversationTurn, EditMode, User } from './types.js';

// Passed in, so the tests can replace the Coauthor session and the agent with fakes.
export type ChatDependencies = {
  openDocumentSession: (mode: EditMode, user: User) => Promise<DocumentSession>;
  runAgent: (request: ChatRequest, history: ModelMessage[], session: DocumentSession) => Promise<{ text: string }>;
};

// What happened with the agent's edits, for the model in the next turns and for the terminal.
const describeOutcome = (turn: ConversationTurn) => turn.edited ?
  `Edits made in the document${turn.mode === 'suggest' ? ', as suggestions' : ''}.` :
  'No document edits.';

/**
 * The chat: one Coauthor session and one agent run per message. Each person has their own conversations, kept in memory.
 */
export function createChat({ openDocumentSession, runAgent }: ChatDependencies) {
  const conversations = createConversationStore<ConversationTurn>();

  // One turn: open a session on the document, run the agent, apply its edits, and close the session. The edits are in
  // the document when the reply goes out, so the reply does not carry them. If the agent fails, nothing is applied.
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
      // After an apply, closing loses nothing. After a failure, closing throws away the edits that were not applied.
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
