import { randomUUID } from 'node:crypto';
import type { ModelMessage } from 'ai';
import { createConversationStore, logTurn, toModelMessages } from 'ckeditor5-ai-samples-shared/backend/conversations';
import { errorDetails, logFlow } from 'ckeditor5-ai-samples-shared/backend/log';
import type { DocumentSession } from './coauthor.js';
import type { ChatRequest, ChatResponse, ConversationTurn, ReviewStates } from './types.js';

// Passed in, so the tests can replace the Coauthor session and the agent with fakes.
export type ChatDependencies = {
  openDocumentSession: (request: ChatRequest) => Promise<DocumentSession>;
  runAgent: (request: ChatRequest, history: ModelMessage[], session: DocumentSession) => Promise<{ text: string }>;
};

const EDIT_OUTCOMES: Record<ConversationTurn['applyMode'], string> = {
  propose: 'Edits proposed to the person.',
  apply: 'Edits applied to the document.',
  suggest: 'Edits added to the document as suggestions.',
};

// What happened with the agent's edits, for the model in the next turns and for the terminal.
const describeOutcome = (turn: ConversationTurn) => turn.proposal ? EDIT_OUTCOMES[turn.applyMode] : 'No document edits.';

/**
 * The chat: one Coauthor session and one agent run per message. Conversations are kept in memory.
 */
export function createChat({ openDocumentSession, runAgent }: ChatDependencies) {
  const conversations = createConversationStore<ConversationTurn>();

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
      const history = toModelMessages(conversations.turnsOf(request.conversationId), describeOutcome);
      const conversationId = request.conversationId ?? randomUUID();
      const turn = await logTurn(conversationId, () => runTurn(request, history), describeOutcome);

      conversations.add(conversationId, undefined, turn);

      return { conversationId, ...turn };
    },

    listConversations: () => conversations.list(),

    getConversation: (id: string) => conversations.get(id),

    // The person's decisions on the proposed changes of one reply, so the reply shows them when it is loaded again.
    saveReview(id: string, turnId: string, states: ReviewStates): void {
      conversations.findTurn(id, turnId).reviewStates = [...states];
    },
  };
}

export type ChatService = ReturnType<typeof createChat>;
