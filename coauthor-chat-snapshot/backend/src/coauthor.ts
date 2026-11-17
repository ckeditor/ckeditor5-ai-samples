import { createMCPClient } from '@ai-sdk/mcp';
import type { ToolSet } from 'ai';
import { SignJWT } from 'jose';
import { logFlow } from './log.js';
import type { ChatRequest, CollaborationData, DocumentSnapshot } from './types.js';

export type CoauthorConfig = {
  /** The address of Cloud Services, such as `https://your-organization.cke-cs.com`. */
  url: string;
  environmentId: string;
  accessKey: string;
  bundleVersion: string;
};

/**
 * A Coauthor session on the snapshot of the document that the person has open, for one chat turn.
 *
 * `readEdits()` returns the working copy after the agent's edits, or `null` if the agent made none. Each block of the
 * working copy keeps the `data-id` of the snapshot, so the browser diffs it against its own snapshot. A block that the
 * agent added has no `data-id`.
 */
export type DocumentSession = {
  tools: ToolSet;
  instructions: string;
  readEdits(): Promise<string | null>;
  close(): Promise<void>;
};

// The snapshot that the browser took, sent unchanged, with the threads, comments and suggestions that its markers name,
// in the snake_case fields of a Cloud Services document export.
export type SnapshotTarget = {
  snapshot: Record<string, unknown>;
  threads: Array<Record<string, unknown>>;
  comments: Array<Record<string, unknown>>;
  suggestions: Array<Record<string, unknown>>;
};

// The tools the agent gets: reading, editing and checking. Nothing is applied on the server, because the browser applies
// the result in the open editor. So the agent gets no `apply` or `finish`, and no tool that writes comments or decides
// suggestions, which work on live documents only.
const DOCUMENT_TOOLS = [
  'getEditorGuidance',
  'readDocument',
  'readComments',
  'readSuggestions',
  'searchDocument',
  'validateHtml',
  'editDocument',
  'moveBlocks',
  'removeBlocks',
  'replaceBlocks',
  'rewriteBlocks',
  'insertBlocks',
];

const AGENT_ACTOR = { id: 'chat-agent', name: 'AI assistant' };
const INSTRUCTIONS_URI = 'editor://instructions';
const TOKEN_LIFETIME_SECONDS = 60 * 60;
const BACKEND_PERMISSIONS = ['sessions:open', 'sessions:read', 'sessions:close'];

/**
 * Returns the function that opens a Coauthor session for a chat turn.
 *
 * The backend calls the REST API of Coauthor with a backend token that it signs with the access key of its
 * environment. The agent calls the MCP tools with a session token, which works for its own session only.
 */
export function createDocumentSessionOpener({ url, environmentId, accessKey, bundleVersion }: CoauthorConfig) {
  const environmentUrl = new URL(`/toolkit/v1/environments/${environmentId}`, url).href;
  const key = new TextEncoder().encode(accessKey);

  async function send<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const response = await fetch(`${environmentUrl}${path}`, {
      method,
      headers: { Authorization: `Bearer ${await signBackendToken()}`, 'Content-Type': 'application/json' },
      body: body === undefined ? null : JSON.stringify(body),
    }).catch((error: Error) => {
      throw new Error(`Could not reach Coauthor at ${environmentUrl}: ${(error.cause as Error | undefined)?.message ?? error.message}`);
    });

    if (!response.ok) {
      throw new Error(`Coauthor ${method} ${path} failed (HTTP ${response.status}): ${await response.text()}`);
    }

    return response.status === 204 ? undefined as T : await response.json() as T;
  }

  function signBackendToken(): Promise<string> {
    const issuedAt = Math.floor(Date.now() / 1000);

    // A session on a snapshot needs `*` in `documents`: the snapshot is not a document of the environment.
    return new SignJWT({ auth: { toolkit: { permissions: BACKEND_PERMISSIONS, documents: { '*': {} } } } })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setAudience(environmentId)
      .setSubject('chat-backend')
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + TOKEN_LIFETIME_SECONDS)
      .sign(key);
  }

  const closeSession = (sessionId: string) => send<void>('POST', `/sessions/${sessionId}/close`);

  return async (request: ChatRequest): Promise<DocumentSession> => {
    // The snapshot is the baseline of the session and its first working copy, with the `data-id`s of the browser.
    // Coauthor never applies a session on a snapshot: the browser applies the working copy, so the editor and the
    // person decide what lands.
    const session = await send<{ id: string; token: string }>('POST', '/sessions', {
      target: { type: 'snapshot', bundleVersion, ...toSnapshotTarget(request.snapshot, request.collaborationData) },
      actor: AGENT_ACTOR,
      mode: 'direct',
    });

    try {
      const client = await createMCPClient({
        clientName: 'chat-backend',
        transport: { type: 'http', url: `${environmentUrl}/mcp`, headers: { Authorization: `Bearer ${session.token}` } },
      });
      const definitions = await client.listTools();
      const tools = client.toolsFromDefinitions({
        ...definitions,
        tools: definitions.tools.filter(tool => DOCUMENT_TOOLS.includes(tool.name)),
      });

      logFlow('Coauthor session opened', { Session: session.id, Tools: Object.keys(tools).join(', ') });

      return {
        tools,
        instructions: client.instructions ?? await readInstructions(client),
        async readEdits() {
          const workingCopy = await send<{ html: string; workingCopyVersion: number }>(
            'GET', `/sessions/${session.id}/working-copy`,
          );

          // The version counts the writes that nobody applied. This backend never applies, so it counts every write.
          return workingCopy.workingCopyVersion > 0 ? workingCopy.html : null;
        },
        async close() {
          await client.close();
          await closeSession(session.id);
        },
      };
    } catch (error) {
      await closeSession(session.id);

      throw error;
    }
  };
}

async function readInstructions(client: Awaited<ReturnType<typeof createMCPClient>>): Promise<string> {
  const { contents } = await client.readResource({ uri: INSTRUCTIONS_URI });

  return contents.map(content => 'text' in content ? content.text : '').join('\n');
}

/**
 * Returns the target of a session on the browser's snapshot: the snapshot unchanged, and the comment threads, comments
 * and suggestions that its markers name. A snapshot holds only the markers, so the rest goes next to it, in the fields
 * of a Cloud Services document export.
 */
export function toSnapshotTarget(
  snapshot: DocumentSnapshot,
  { commentThreads, suggestions }: CollaborationData,
): SnapshotTarget {
  return {
    snapshot,
    threads: commentThreads.map(thread => ({
      id: thread.threadId,
      author_id: thread.comments[0]?.authorId ?? AGENT_ACTOR.id,
      created_at: thread.comments[0]?.createdAt,
      context: thread.context ?? null,
      resolved_at: thread.resolvedAt ?? null,
      resolved_by: thread.resolvedBy ?? null,
      unlinked_at: thread.unlinkedAt ?? null,
    })),
    comments: commentThreads.flatMap(thread => thread.comments.map(comment => ({
      id: comment.commentId,
      thread_id: thread.threadId,
      content: comment.content,
      user: { id: comment.authorId },
      created_at: comment.createdAt,
    }))),
    suggestions: suggestions.map(suggestion => ({
      id: suggestion.id,
      type: suggestion.type,
      author_id: suggestion.authorId,
      created_at: suggestion.createdAt,
      has_comments: suggestion.hasComments ?? false,
      data: suggestion.data ?? null,
      attributes: suggestion.attributes ?? {},
    })),
  };
}
