import type { ToolSet } from 'ai';
import {
  COAUTHOR_DOCUMENT_TOOLS,
  applySession,
  connectCoauthorMcp,
  createCoauthorRequest,
  signToolkitToken,
  type CoauthorEnvironment,
  type CoauthorRequest,
} from './coauthor-api.js';
import type { CoauthorActor, WorkingCopy } from './coauthor-snapshot.js';

export type CoauthorLiveConfig = CoauthorEnvironment & {
  documentId: string;
  bundleVersion?: string;
  clientName?: string;
  toolNames?: readonly string[];
};

export type LiveSessionOptions = {
  actor: CoauthorActor;
  mode?: 'suggest' | 'direct';
};

export type LiveDocumentSession = {
  readonly tools: ToolSet;
  readonly instructions: string;
  readWorkingCopy(): Promise<WorkingCopy>;
  apply(): Promise<void>;
  close(): Promise<void>;
};

const BACKEND_PERMISSIONS = ['sessions:open', 'sessions:read', 'sessions:apply', 'sessions:close'];

/**
 * Opens and manages Coauthor sessions on a live Cloud Services document (`target.type: 'live'`).
 * Edits wait in the working copy (`applyOn: 'request'`) until `apply()` writes them to the document.
 */
export class CoauthorLiveSessions {
  private readonly environment: CoauthorEnvironment;
  private readonly documentId: string;
  private readonly bundleVersion?: string;
  private readonly clientName: string;
  private readonly toolNames: readonly string[];
  private readonly send: CoauthorRequest;

  constructor({
    documentId,
    bundleVersion,
    clientName = 'chat-backend',
    toolNames = COAUTHOR_DOCUMENT_TOOLS,
    ...environment
  }: CoauthorLiveConfig) {
    this.environment = environment;
    this.documentId = documentId;
    this.bundleVersion = bundleVersion;
    this.clientName = clientName;
    this.toolNames = toolNames;
    this.send = createCoauthorRequest(environment, () => signToolkitToken(environment, {
      auth: { toolkit: { permissions: BACKEND_PERMISSIONS, documents: { [documentId]: {} } } },
    }, clientName));
  }

  async open({ actor, mode = 'suggest' }: LiveSessionOptions): Promise<LiveDocumentSession> {
    const session = await this.openRestSession(actor, mode);

    try {
      const mcp = await connectCoauthorMcp(this.environment, {
        token: session.token,
        clientName: this.clientName,
        toolNames: this.toolNames,
      });

      return {
        tools: mcp.tools,
        instructions: mcp.instructions,
        readWorkingCopy: () => this.send<WorkingCopy>('GET', `/sessions/${session.id}/working-copy`),
        apply: () => applySession(this.send, session.id),
        close: async () => {
          await mcp.close();
          await this.closeSession(session.id);
        },
      };
    } catch (error) {
      await this.closeSession(session.id).catch(() => {});

      throw error;
    }
  }

  private async openRestSession(actor: CoauthorActor, mode: 'suggest' | 'direct'): Promise<{ id: string; token: string }> {
    const body = {
      target: {
        type: 'live',
        documentId: this.documentId,
        ...(this.bundleVersion ? { bundleVersion: this.bundleVersion } : {}),
      },
      actor,
      mode,
      applyOn: 'request',
    };

    try {
      return await this.send<{ id: string; token: string }>('POST', '/sessions', body);
    } catch (error) {
      const stale = String(error).match(/session-already-open[\s\S]*?Session '([0-9a-f-]+)'/);

      if (!stale) {
        throw error;
      }

      await this.closeSession(stale[1]);

      return this.send<{ id: string; token: string }>('POST', '/sessions', body);
    }
  }

  private closeSession(sessionId: string): Promise<void> {
    return this.send<void>('POST', `/sessions/${sessionId}/close`);
  }
}
