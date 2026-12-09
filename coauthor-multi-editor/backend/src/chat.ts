import { randomUUID } from 'node:crypto';
import type { ModelMessage } from 'ai';
import { ConversationStore, toModelMessages } from 'ckeditor5-ai-samples-shared/backend/conversations';
import { EDITORS } from '../../editor/editors.js';
import type { MultiEditorAgent } from './agent.js';
import type { MultiEditorCoauthor } from './coauthor.js';
import type { ChatRequest, ChatResponse, ConversationTurn, User } from './types.js';

type CoauthorConnector = Pick<MultiEditorCoauthor, 'connect'>;
type AgentRunner = Pick<MultiEditorAgent, 'run'>;

function describeOutcome({ editors, mode }: ConversationTurn): string {
  const lines = editors.filter(outcome => outcome.edited || outcome.error).map(outcome => {
    const title = EDITORS.find(editor => editor.id === outcome.editor)!.title;

    return `${title}: ${outcome.error ?? `edits made in the document${mode === 'suggest' ? ', as suggestions' : ''}.`}`;
  });

  return lines.length ? lines.join(' ') : 'No document edits.';
}

/**
 * Coordinates multi-editor chat turns and per-user conversation history in memory.
 */
export class MultiEditorChat {
  private readonly coauthor: CoauthorConnector;
  private readonly agent: AgentRunner;
  private readonly conversations = new ConversationStore<ConversationTurn>();

  constructor(coauthor: CoauthorConnector, agent: AgentRunner) {
    this.coauthor = coauthor;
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

  private async runTurn(request: ChatRequest, user: User, history: ModelMessage[]): Promise<ConversationTurn> {
    const connection = await this.coauthor.connect(request.mode, user);

    try {
      const result = await this.agent.run(request, history, connection);
      const editors = await connection.finish();

      return { id: randomUUID(), userMsg: request.userMsg, assistantMsg: result.text, mode: request.mode, editors };
    } finally {
      await connection.close();
    }
  }
}
