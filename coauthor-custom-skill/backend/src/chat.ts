import { randomUUID } from 'node:crypto';
import type { ModelMessage } from 'ai';
import type { SnapshotDocumentSession, SnapshotSessionTarget } from 'ckeditor5-ai-samples-shared/backend/coauthor-snapshot';
import { ConversationStore, logTurn, toModelMessages } from 'ckeditor5-ai-samples-shared/backend/conversations';
import { errorDetails, logFlow } from 'ckeditor5-ai-samples-shared/backend/log';
import type { ChatAgent } from './agent.js';
import type { ChatRequest, ChatResponse, ConversationTurn } from './types.js';

export type ProposeDocumentSession = Pick<SnapshotDocumentSession, 'tools' | 'instructions' | 'readEdits' | 'close'>;

export interface SnapshotSessionOpener {
  open(target: SnapshotSessionTarget): Promise<ProposeDocumentSession>;
}

const describeOutcome = (turn: ConversationTurn) => (turn.proposal ? 'Edits proposed to the person.' : 'No document edits.');

export class CatalogChatService {
  private readonly sessions: SnapshotSessionOpener;
  private readonly agent: ChatAgent;
  private readonly conversations = new ConversationStore<ConversationTurn>();

  constructor(sessions: SnapshotSessionOpener, agent: ChatAgent) {
    this.sessions = sessions;
    this.agent = agent;
  }

  async sendMessage(request: ChatRequest): Promise<ChatResponse> {
    const history = toModelMessages(this.conversations.turnsOf(request.conversationId), describeOutcome);
    const conversationId = request.conversationId ?? randomUUID();
    const turn = await logTurn(conversationId, () => this.runTurn(request, history), describeOutcome);

    this.conversations.add(conversationId, undefined, turn);

    return { conversationId, ...turn };
  }

  private async runTurn(request: ChatRequest, history: ModelMessage[]): Promise<ConversationTurn> {
    let proposal: ConversationTurn['proposal'] = null;
    let processingError: string | undefined;

    const session = await this.sessions.open({ snapshot: request.snapshot, collaborationData: { commentThreads: [], suggestions: [] } });

    try {
      const result = await this.agent.run(request.userMsg, history, session);

      try {
        const modifiedHtml = await session.readEdits();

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
        proposal,
        ...(processingError === undefined ? {} : { processingError }),
      };
    } finally {
      await session.close();
    }
  }
}
