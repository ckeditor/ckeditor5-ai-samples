import type { ToolSet } from 'ai';
import {
  connectCoauthorMcp,
  createCoauthorRequest,
  signToolkitToken,
  type CoauthorEnvironment,
} from 'ckeditor5-ai-samples-shared/backend/coauthor-api';
import { logFlow } from 'ckeditor5-ai-samples-shared/backend/log';
import type { EditMode, User } from './types.js';

export type CoauthorConfig = CoauthorEnvironment & {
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
export function createDocumentSessionOpener({ documentId, ...environment }: CoauthorConfig) {
  // The backend token gives access to the example document only.
  const send = createCoauthorRequest(environment, () => signToolkitToken(environment, {
    auth: { toolkit: { permissions: BACKEND_PERMISSIONS, documents: { [documentId]: {} } } },
  }, 'chat-backend'));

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
      const mcp = await connectCoauthorMcp(environment, { token: session.token, clientName: 'chat-backend', toolNames: DOCUMENT_TOOLS });

      logFlow('Coauthor session opened', { Session: session.id, For: user.name, Mode: mode, Tools: Object.keys(mcp.tools).join(', ') });

      return {
        tools: mcp.tools,
        instructions: mcp.instructions,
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
          await mcp.close();
          await closeSession(session.id);
        },
      };
    } catch (error) {
      await closeSession(session.id);

      throw error;
    }
  };
}
