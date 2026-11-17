import { randomUUID } from 'node:crypto';
import type { ModelMessage } from 'ai';
import type { DocumentSession } from './coauthor.js';
import { errorDetails, flowContext, logFlow } from './log.js';
import type { ChatRequest, ChatResponse, ConversationTurn, EditMode, User } from './types.js';

export class ChatError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

// Passed in, so the tests can replace the Coauthor session and the agent with fakes.
export type ChatDependencies = {
  openDocumentSession: (mode: EditMode, user: User) => Promise<DocumentSession>;
  runAgent: (request: ChatRequest, history: ModelMessage[], session: DocumentSession) => Promise<{ text: string }>;
};

type Conversation = { id: string; userId: string; title: string; turns: ConversationTurn[] };

/**
 * The chat: one Coauthor session and one agent run per message. Each person has their own conversations, kept in memory.
 */
export function createChat({ openDocumentSession, runAgent }: ChatDependencies) {
  const conversations = new Map<string, Conversation>();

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
      const conversationId = request.conversationId ?? randomUUID();
      const conversation = conversations.get(conversationId);

      if (request.conversationId && conversation?.userId !== user.id) throw new ChatError(404, 'Conversation not found');

      const history = toModelMessages(conversation?.turns ?? []);
      const turn = await flowContext.run({ conversationId, requestId: randomUUID() }, async () => {
        const started = performance.now();
        try {
          const result = await runTurn(request, user, history);
          logFlow('Response to user', {
            Reply: result.assistantMsg,
            Outcome: result.processingError ?? (result.edited ? `Document edited (${result.mode})` : 'No document changes'),
            'Elapsed (ms)': Math.round(performance.now() - started),
          });
          return result;
        } catch (error) {
          logFlow('Request failed', { Error: errorDetails(error) }, 'error');
          throw error;
        }
      });

      if (conversation) {
        conversation.turns.push(turn);
      } else {
        conversations.set(conversationId, { id: conversationId, userId: user.id, title: request.userMsg, turns: [turn] });
      }

      return { conversationId, ...turn };
    },

    listConversations: (user: User) => Array.from(conversations.values())
      .filter(conversation => conversation.userId === user.id)
      .map(({ id, title }) => ({ id, title })),

    getConversation(id: string, user: User): { id: string; turns: ConversationTurn[] } {
      const conversation = conversations.get(id);
      if (conversation?.userId !== user.id) throw new ChatError(404, 'Conversation not found');
      return { id, turns: conversation.turns };
    },
  };
}

export type ChatService = ReturnType<typeof createChat>;

// The earlier turns of the conversation, for the model. They hold the messages and what happened with the edits, but
// no document HTML and no tool calls: the agent reads the current document with the tools.
function toModelMessages(turns: readonly ConversationTurn[]): ModelMessage[] {
  return turns.flatMap((turn): ModelMessage[] => {
    const outcome = turn.processingError ?? (turn.edited ?
      `Edits made in the document${turn.mode === 'suggest' ? ', as suggestions' : ''}.` :
      'No document edits.');

    return [
      { role: 'user', content: turn.userMsg },
      { role: 'assistant', content: `${turn.assistantMsg}\n\n[Backend processing outcome: ${outcome}]` },
    ];
  });
}
