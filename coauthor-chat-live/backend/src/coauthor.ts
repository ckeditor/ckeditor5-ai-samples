import { createMCPClient } from '@ai-sdk/mcp';
import type { ToolSet } from 'ai';
import { SignJWT } from 'jose';
import { logFlow } from './log.js';
import type { EditMode, User } from './types.js';

export type CoauthorConfig = {
  /** The address of Cloud Services, such as `https://your-organization.cke-cs.com`. */
  url: string;
  environmentId: string;
  accessKey: string;
  /** The document in Cloud Services that the sessions work on. */
  documentId: string;
};

/**
 * A Coauthor session on the live document, for one chat turn. The session holds the agent's edits in a working copy.
 *
 * `finish()` applies them to the document in one step, and says whether the agent changed it. Every open editor then
 * shows the edits.
 */
export type DocumentSession = {
  tools: ToolSet;
  instructions: string;
  finish(): Promise<{ edited: boolean }>;
  close(): Promise<void>;
};

// The tools the agent gets: reading, checking and editing. The backend keeps `apply` and `finish` to itself, and the
// agent cannot switch the mode that the person picked. A comment would go into the document at once, which Coauthor
// refuses while the session holds unapplied edits, so the agent gets no tool that writes comments.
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

const INSTRUCTIONS_URI = 'editor://instructions';
const TOKEN_LIFETIME_SECONDS = 60 * 60;
const BACKEND_PERMISSIONS = ['sessions:open', 'sessions:read', 'sessions:apply', 'sessions:close'];

/**
 * Returns the function that opens a Coauthor session for a chat turn, in the mode that the person picked.
 *
 * The actor of the session is the person's own assistant. Coauthor allows one open session per actor and document, so
 * the agents of several people work on the same document at the same time.
 *
 * The backend calls the REST API of Coauthor with a backend token that it signs with the access key of its
 * environment. The agent calls the MCP tools with a session token, which works for its own session only.
 */
export function createDocumentSessionOpener({ url, environmentId, accessKey, documentId }: CoauthorConfig) {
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

  // The backend token gives access to the example document only.
  function signBackendToken(): Promise<string> {
    const issuedAt = Math.floor(Date.now() / 1000);

    return new SignJWT({ auth: { toolkit: { permissions: BACKEND_PERMISSIONS, documents: { [documentId]: {} } } } })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setAudience(environmentId)
      .setSubject('chat-backend')
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + TOKEN_LIFETIME_SECONDS)
      .sign(key);
  }

  const closeSession = (sessionId: string) => send<void>('POST', `/sessions/${sessionId}/close`);

  return async (mode: EditMode, user: User): Promise<DocumentSession> => {
    // A session on the live document. With `applyOn: request`, the agent's edits wait in the working copy until the
    // backend applies them, after the agent has finished.
    const session = await send<{ id: string; token: string }>('POST', '/sessions', {
      target: { type: 'live', documentId },
      // The suggestions of the agent carry this name.
      actor: { id: `assistant-${user.id}`, name: `${user.name}'s assistant` },
      mode,
      applyOn: 'request',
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

      logFlow('Coauthor session opened', { Session: session.id, For: user.name, Mode: mode, Tools: Object.keys(tools).join(', ') });

      return {
        tools,
        instructions: client.instructions ?? await readInstructions(client),
        async finish() {
          // The version counts the edits that nobody applied yet.
          const { workingCopyVersion } = await send<{ workingCopyVersion: number }>('GET', `/sessions/${session.id}`);

          if (workingCopyVersion === 0) {
            return { edited: false };
          }

          // One call writes the working copy into the document. A change of more than about 38,000 characters takes
          // several calls: Coauthor then answers `409 apply-unfinished`, and the example reports the error.
          await send<object>('POST', `/sessions/${session.id}/apply`);

          return { edited: true };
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
