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

export type DocumentSession = {
  tools: ToolSet;
  instructions: string;
  readEdits(): Promise<string | null>;
  close(): Promise<void>;
};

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

export function createDocumentSessionOpener({ bundleVersion, ...environment }: CoauthorConfig) {
  const send = createCoauthorRequest(environment, () =>
    signToolkitToken(
      environment,
      {
        auth: { toolkit: { permissions: BACKEND_PERMISSIONS, documents: { '*': {} } } },
      },
      'chat-backend',
    ),
  );

  const closeSession = (sessionId: string) => send<void>('POST', `/sessions/${sessionId}/close`);

  return async (request: ChatRequest): Promise<DocumentSession> => {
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
          const workingCopy = await send<{ html: string; workingCopyVersion: number }>('GET', `/sessions/${session.id}/working-copy`);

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
