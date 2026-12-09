import { randomUUID } from 'node:crypto';
import type { ModelMessage } from 'ai';
import type {
  CoauthorActor,
  SnapshotDocumentSession,
  SnapshotSessionTarget,
} from 'ckeditor5-ai-samples-shared/backend/coauthor-snapshot';
import { ConversationStore, toModelMessages } from 'ckeditor5-ai-samples-shared/backend/conversations';
import type { ChatAgent } from './agent.js';
import type { ChatRequest, ChatResponse, ConversationTurn, ReviewStates, User } from './types.js';

export type ProposeDocumentSession = Pick<SnapshotDocumentSession, 'tools' | 'instructions' | 'readEdits' | 'close'>;

export interface SnapshotSessionOpener {
  open(target: SnapshotSessionTarget, actor?: CoauthorActor): Promise<ProposeDocumentSession>;
}

const describeOutcome = (turn: ConversationTurn) => turn.proposal ? 'Edits proposed to the person.' : 'No document edits.';

/**
 * Coordinates snapshot-based chat turns, returning proposed HTML edits for browser review without applying on the server.
 */
export class ProposeChatService {
  private readonly sessions: SnapshotSessionOpener;
  private readonly agent: ChatAgent;
  private readonly conversations = new ConversationStore<ConversationTurn>();

  constructor(sessions: SnapshotSessionOpener, agent: ChatAgent) {
    this.sessions = sessions;
    this.agent = agent;
  }

  async sendMessage(request: ChatRequest, user: User): Promise<ChatResponse> {
    const history = toModelMessages(this.conversations.turnsOf(request.conversationId, user.id), describeOutcome);
    const conversationId = request.conversationId ?? randomUUID();
    const turn = await this.runTurn(request, user, history);

    this.conversations.add(conversationId, user.id, turn);

    return { conversationId, ...turn };
  }

  listConversations(user: User): Array<{ id: string; title: string }> {
    return this.conversations.list(user.id);
  }

  getConversation(id: string, user: User): { id: string; turns: ConversationTurn[] } {
    return this.conversations.get(id, user.id);
  }

  saveReview(id: string, turnId: string, states: ReviewStates, user: User): void {
    this.conversations.findTurn(id, turnId, user.id).reviewStates = [...states];
  }

  private async runTurn(request: ChatRequest, user: User, history: ModelMessage[]): Promise<ConversationTurn> {
    let proposal: ConversationTurn['proposal'] = null;
    let processingError: string | undefined;

    const session = await this.sessions.open(
      { snapshot: request.snapshot, collaborationData: request.collaborationData },
      { id: `assistant-${user.id}`, name: `${user.name}'s assistant` },
    );

    try {
      const result = await this.agent.run(request.userMsg, history, session);

      try {
        const modifiedHtml = await session.readEdits();

        if (modifiedHtml !== null) {
          proposal = { snapshot: request.snapshot, modifiedHtml };
        }
      } catch {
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
