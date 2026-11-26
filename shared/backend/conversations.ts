import { randomUUID } from 'node:crypto';
import type { ModelMessage } from 'ai';
import { HttpError } from './http.js';
import { errorDetails, flowContext, logFlow } from './log.js';

/** What every chat turn holds. Each example adds what happened with the agent's edits. */
export type BaseTurn = {
  id: string;
  userMsg: string;
  assistantMsg: string;
  processingError?: string;
};

/** A short line about the agent's edits in a turn, such as "Edits applied to the document.". */
export type DescribeOutcome<Turn extends BaseTurn> = (turn: Turn) => string;

type Conversation<Turn> = { id: string; ownerId: string | undefined; title: string; turns: Turn[] };

/**
 * In-memory conversation store. Pass `ownerId` to isolate conversations per user; omit it on single-user pages.
 */
export class ConversationStore<Turn extends BaseTurn> {
  private readonly conversations = new Map<string, Conversation<Turn>>();

  turnsOf(id: string | undefined, ownerId?: string): readonly Turn[] {
    return id === undefined ? [] : this.find(id, ownerId).turns;
  }

  add(id: string, ownerId: string | undefined, turn: Turn): void {
    const conversation = this.conversations.get(id);

    if (conversation) {
      conversation.turns.push(turn);
    } else {
      this.conversations.set(id, { id, ownerId, title: turn.userMsg, turns: [turn] });
    }
  }

  list(ownerId?: string): Array<{ id: string; title: string }> {
    return Array.from(this.conversations.values())
      .filter(conversation => conversation.ownerId === ownerId)
      .map(({ id, title }) => ({ id, title }));
  }

  get(id: string, ownerId?: string): { id: string; turns: Turn[] } {
    return { id, turns: this.find(id, ownerId).turns };
  }

  findTurn(id: string, turnId: string, ownerId?: string): Turn {
    const conversation = this.conversations.get(id);
    const turn = conversation && conversation.ownerId === ownerId
      ? conversation.turns.find(candidate => candidate.id === turnId)
      : undefined;

    if (!turn) {
      throw new HttpError(404, 'Reply not found');
    }

    return turn;
  }

  private find(id: string, ownerId: string | undefined): Conversation<Turn> {
    const conversation = this.conversations.get(id);

    if (!conversation || conversation.ownerId !== ownerId) {
      throw new HttpError(404, 'Conversation not found');
    }

    return conversation;
  }
}

export function createConversationStore<Turn extends BaseTurn>(): ConversationStore<Turn> {
  return new ConversationStore<Turn>();
}

export function logTurn<Turn extends BaseTurn>(
  conversationId: string,
  run: () => Promise<Turn>,
  describeOutcome: DescribeOutcome<Turn>,
): Promise<Turn> {
  return flowContext.run({ conversationId, requestId: randomUUID() }, async () => {
    const started = performance.now();

    try {
      const turn = await run();

      logFlow('Response to user', {
        Reply: turn.assistantMsg,
        Outcome: turn.processingError ?? describeOutcome(turn),
        'Elapsed (ms)': Math.round(performance.now() - started),
      });

      return turn;
    } catch (error) {
      logFlow('Request failed', { Error: errorDetails(error) }, 'error');

      throw error;
    }
  });
}

export function toModelMessages<Turn extends BaseTurn>(
  turns: readonly Turn[],
  describeOutcome: DescribeOutcome<Turn>,
): ModelMessage[] {
  return turns.flatMap((turn): ModelMessage[] => [
    { role: 'user', content: turn.userMsg },
    {
      role: 'assistant',
      content: `${turn.assistantMsg}\n\n[Backend processing outcome: ${turn.processingError ?? describeOutcome(turn)}]`,
    },
  ]);
}
