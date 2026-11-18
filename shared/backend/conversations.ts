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
 * The conversations of the chat, kept in memory. Your application keeps them in its database.
 *
 * `ownerId` keeps the conversations of several people apart: a person sees only their own. On a page with one person,
 * leave it out.
 */
export function createConversationStore<Turn extends BaseTurn>() {
  const conversations = new Map<string, Conversation<Turn>>();

  function find(id: string, ownerId: string | undefined): Conversation<Turn> {
    const conversation = conversations.get(id);

    if (!conversation || conversation.ownerId !== ownerId) throw new HttpError(404, 'Conversation not found');

    return conversation;
  }

  return {
    /** The turns of a conversation so far, or none for a new one. */
    turnsOf(id: string | undefined, ownerId?: string): readonly Turn[] {
      return id === undefined ? [] : find(id, ownerId).turns;
    },

    /** Adds a turn. The first message of a new conversation is its title. */
    add(id: string, ownerId: string | undefined, turn: Turn): void {
      const conversation = conversations.get(id);

      if (conversation) {
        conversation.turns.push(turn);
      } else {
        conversations.set(id, { id, ownerId, title: turn.userMsg, turns: [turn] });
      }
    },

    list(ownerId?: string): Array<{ id: string; title: string }> {
      return Array.from(conversations.values())
        .filter(conversation => conversation.ownerId === ownerId)
        .map(({ id, title }) => ({ id, title }));
    },

    get(id: string, ownerId?: string): { id: string; turns: Turn[] } {
      return { id, turns: find(id, ownerId).turns };
    },

    findTurn(id: string, turnId: string, ownerId?: string): Turn {
      const conversation = conversations.get(id);
      const turn = conversation?.ownerId === ownerId ? conversation?.turns.find(turn => turn.id === turnId) : undefined;

      if (!turn) throw new HttpError(404, 'Reply not found');

      return turn;
    },
  };
}

/**
 * Runs one chat turn, and prints in the terminal how it ended and how long it took. Every log line of the turn carries
 * the ID of the request.
 */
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

/**
 * The earlier turns of the conversation, for the model. They hold the messages and what happened with the edits, but
 * no document HTML and no tool calls: the agent reads the current document with the tools.
 */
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
