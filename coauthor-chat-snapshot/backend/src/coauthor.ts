import type { ToolSet } from 'ai';
import {
  connectCoauthorMcp,
  createCoauthorRequest,
  signToolkitToken,
  type CoauthorEnvironment,
} from 'ckeditor5-ai-samples-shared/backend/coauthor-api';
import { logFlow } from 'ckeditor5-ai-samples-shared/backend/log';
import { toSnapshotTarget } from 'ckeditor5-ai-samples-shared/backend/snapshot';
import type { ChatRequest } from './types.js';

export type CoauthorConfig = CoauthorEnvironment & { bundleVersion: string };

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
const BACKEND_PERMISSIONS = ['sessions:open', 'sessions:read', 'sessions:close'];

/**
 * Returns the function that opens a Coauthor session for a chat turn.
 *
 * The backend calls the REST API of Coauthor with a backend token that it signs with the access key of its
 * environment. The agent calls the MCP tools with a session token, which works for its own session only.
 */
export function createDocumentSessionOpener({ bundleVersion, ...environment }: CoauthorConfig) {
  // A session on a snapshot needs `*` in `documents`: the snapshot is not a document of the environment.
  const send = createCoauthorRequest(environment, () => signToolkitToken(environment, {
    auth: { toolkit: { permissions: BACKEND_PERMISSIONS, documents: { '*': {} } } },
  }, 'chat-backend'));

  const closeSession = (sessionId: string) => send<void>('POST', `/sessions/${sessionId}/close`);

  return async (request: ChatRequest): Promise<DocumentSession> => {
    // The snapshot is the baseline of the session and its first working copy, with the `data-id`s of the browser.
    // Coauthor never applies a session on a snapshot: the browser applies the working copy, so the editor and the
    // person decide what lands.
    const session = await send<{ id: string; token: string }>('POST', '/sessions', {
      target: { type: 'snapshot', bundleVersion, ...toSnapshotTarget(request.snapshot, request.collaborationData, AGENT_ACTOR.id) },
      actor: AGENT_ACTOR,
      mode: 'direct',
    });

    try {
      const mcp = await connectCoauthorMcp(environment, { token: session.token, clientName: 'chat-backend', toolNames: DOCUMENT_TOOLS });

      logFlow('Coauthor session opened', { Session: session.id, Tools: Object.keys(mcp.tools).join(', ') });

      return {
        tools: mcp.tools,
        instructions: mcp.instructions,
        async readEdits() {
          const workingCopy = await send<{ html: string; workingCopyVersion: number }>(
            'GET', `/sessions/${session.id}/working-copy`,
          );

          // The version counts the writes that nobody applied. This backend never applies, so it counts every write.
          return workingCopy.workingCopyVersion > 0 ? workingCopy.html : null;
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
