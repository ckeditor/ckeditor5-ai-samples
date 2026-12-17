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
  documentId: string;
};

export type DocumentSession = {
  tools: ToolSet;
  instructions: string;
  finish(): Promise<{ edited: boolean }>;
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

const BACKEND_PERMISSIONS = ['sessions:open', 'sessions:read', 'sessions:apply', 'sessions:close'];

export function createDocumentSessionOpener({ documentId, ...environment }: CoauthorConfig) {
  const send = createCoauthorRequest(environment, () =>
    signToolkitToken(
      environment,
      {
        auth: { toolkit: { permissions: BACKEND_PERMISSIONS, documents: { [documentId]: {} } } },
      },
      'chat-backend',
    ),
  );

  const closeSession = (sessionId: string) => send<void>('POST', `/sessions/${sessionId}/close`);

  return async (mode: EditMode, user: User): Promise<DocumentSession> => {
    const session = await send<{ id: string; token: string }>('POST', '/sessions', {
      target: { type: 'live', documentId },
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
          const { workingCopyVersion } = await send<{ workingCopyVersion: number }>('GET', `/sessions/${session.id}`);

          if (workingCopyVersion === 0) {
            return { edited: false };
          }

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
