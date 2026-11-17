import { randomUUID } from 'node:crypto';
import type { ModelMessage } from 'ai';
import type { DocumentSession } from './coauthor.js';
import { errorDetails, flowContext, logFlow } from './log.js';
import type { ChatRequest, ChatResponse, ConversationTurn, ReviewStates } from './types.js';

export class ChatError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

// Passed in, so the tests can replace the Coauthor session and the agent with fakes.
export type ChatDependencies = {
  openDocumentSession: (request: ChatRequest) => Promise<DocumentSession>;
  runAgent: (request: ChatRequest, history: ModelMessage[], session: DocumentSession) => Promise<{ text: string }>;
};

type Conversation = { id: string; title: string; turns: ConversationTurn[] };

const EDIT_OUTCOMES: Record<ConversationTurn['applyMode'], string> = {
  propose: 'Edits proposed to the person.',
  apply: 'Edits applied to the document.',
  suggest: 'Edits added to the document as suggestions.',
};

/**
 * The chat: one Coauthor session and one agent run per message. Conversations are kept in memory.
 */
export function createChat({ openDocumentSession, runAgent }: ChatDependencies) {
  const conversations = new Map<string, Conversation>();

  // One turn: open a session on the snapshot, run the agent, read its edits, and close the session.
  async function runTurn(request: ChatRequest, history: ModelMessage[]): Promise<ConversationTurn> {
    let proposal: ConversationTurn['proposal'] = null;
    let processingError: string | undefined;

    const session = await openDocumentSession(request);

    try {
      const result = await runAgent(request, history, session);

      try {
        const modifiedHtml = await session.readEdits();

        // The browser diffs the working copy against its own snapshot. The working copy keeps the `data-id`s of that
        // snapshot, and the snapshot names the open editor, so the edits made since then are reconciled.
        if (modifiedHtml !== null) {
          proposal = { snapshot: request.snapshot, modifiedHtml };
        }
        logFlow('Document edit result', { Changed: proposal !== null, ...(proposal ? { HTML: modifiedHtml } : {}) });
      } catch (error) {
        logFlow('Reading the edits failed', { Error: errorDetails(error) }, 'error');
        processingError = 'Reading the document edits failed.';
      }

      return {
        id: randomUUID(),
        userMsg: request.userMsg,
        assistantMsg: result.text,
        applyMode: request.applyMode,
        proposal,
        ...(processingError === undefined ? {} : { processingError }),
      };
    } finally {
      // Closing throws away the edits in the working copy. They are in `proposal` now, and the browser applies them.
      await session.close();
    }
  }

  return {
    async sendMessage(request: ChatRequest): Promise<ChatResponse> {
      const conversationId = request.conversationId ?? randomUUID();
      const conversation = conversations.get(conversationId);

      if (request.conversationId && !conversation) throw new ChatError(404, 'Conversation not found');

      const history = toModelMessages(conversation?.turns ?? []);
      const turn = await flowContext.run({ conversationId, requestId: randomUUID() }, async () => {
        const started = performance.now();
        try {
          const result = await runTurn(request, history);
          logFlow('Response to user', {
            Reply: result.assistantMsg,
            Outcome: result.processingError ?? (result.proposal ? `Edits ready (${result.applyMode})` : 'No document changes'),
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
        conversations.set(conversationId, { id: conversationId, title: request.userMsg, turns: [turn] });
      }

      return { conversationId, ...turn };
    },

    listConversations: () => Array.from(conversations.values(), ({ id, title }) => ({ id, title })),

    getConversation(id: string): { id: string; turns: ConversationTurn[] } {
      const conversation = conversations.get(id);
      if (!conversation) throw new ChatError(404, 'Conversation not found');
      return { id, turns: conversation.turns };
    },

    // The person's decisions on the proposed changes of one reply, so the reply shows them when it is loaded again.
    saveReview(id: string, turnId: string, states: ReviewStates): void {
      const turn = conversations.get(id)?.turns.find(turn => turn.id === turnId);
      if (!turn) throw new ChatError(404, 'Reply not found');
      turn.reviewStates = [...states];
    },
  };
}

export type ChatService = ReturnType<typeof createChat>;

// The earlier turns of the conversation, for the model. They hold the messages and what happened with the edits, but
// no document HTML and no tool calls: the agent reads the current document with the tools.
function toModelMessages(turns: readonly ConversationTurn[]): ModelMessage[] {
  return turns.flatMap((turn): ModelMessage[] => {
    const outcome = turn.processingError ?? (turn.proposal ? EDIT_OUTCOMES[turn.applyMode] : 'No document edits.');

    return [
      { role: 'user', content: turn.userMsg },
      { role: 'assistant', content: `${turn.assistantMsg}\n\n[Backend processing outcome: ${outcome}]` },
    ];
  });
}
