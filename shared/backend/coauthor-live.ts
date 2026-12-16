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
import type { CoauthorActor, WorkingCopy } from './coauthor-rest.js';

export type CoauthorLiveConfig = CoauthorEnvironment & {
  /** The document of every session. Leave it out and give `documentIds` when the sessions work on several documents. */
  documentId?: string;
  /** The documents that the backend token gives access to. `open()` then names the document of each session. */
  documentIds?: readonly string[];
  bundleVersion?: string;
  clientName?: string;
  toolNames?: readonly string[];
  /**
   * `request` (the default): the edits wait in the working copy until `apply()` writes them to the document.
   * `everyWrite`: Coauthor writes each edit to the document at once, so every open editor shows it while the agent works.
   */
  applyOn?: 'request' | 'everyWrite';
};

export type LiveSessionOptions = {
  actor: CoauthorActor;
  mode?: 'suggest' | 'direct';
  /** The document of this session. Needed when the config gives `documentIds`. */
  documentId?: string;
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
 * Opens and manages Coauthor sessions on live Cloud Services documents (`target.type: 'live'`).
 * By default, edits wait in the working copy (`applyOn: 'request'`) until `apply()` writes them to the document.
 */
export class CoauthorLiveSessions {
  private readonly environment: CoauthorEnvironment;
  private readonly documentId?: string;
  private readonly bundleVersion?: string;
  private readonly clientName: string;
  private readonly toolNames: readonly string[];
  private readonly applyOn: 'request' | 'everyWrite';
  private readonly send: CoauthorRequest;

  constructor({
    documentId,
    documentIds = documentId ? [documentId] : [],
    bundleVersion,
    clientName = 'chat-backend',
    toolNames = COAUTHOR_DOCUMENT_TOOLS,
    applyOn = 'request',
    ...environment
  }: CoauthorLiveConfig) {
    this.environment = environment;
    this.documentId = documentId;
    this.bundleVersion = bundleVersion;
    this.clientName = clientName;
    this.toolNames = toolNames;
    this.applyOn = applyOn;
    this.send = createCoauthorRequest(environment, () => signToolkitToken(environment, {
      auth: { toolkit: { permissions: BACKEND_PERMISSIONS, documents: Object.fromEntries(documentIds.map(id => [id, {}])) } },
    }, clientName));
  }

  async open({ actor, mode = 'suggest', documentId = this.documentId }: LiveSessionOptions): Promise<LiveDocumentSession> {
    if (!documentId) {
      throw new Error('CoauthorLiveSessions.open() needs a documentId when the config gives documentIds.');
    }

    const session = await this.openRestSession(documentId, actor, mode);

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
          // The session closes even when the MCP connection is gone already.
          await mcp.close().catch(() => {});
          await this.closeSession(session.id);
        },
      };
    } catch (error) {
      await this.closeSession(session.id).catch(() => {});

      throw error;
    }
  }

  private async openRestSession(documentId: string, actor: CoauthorActor, mode: 'suggest' | 'direct'): Promise<{ id: string; token: string }> {
    const body = {
      target: {
        type: 'live',
        documentId,
        ...(this.bundleVersion ? { bundleVersion: this.bundleVersion } : {}),
      },
      actor,
      mode,
      applyOn: this.applyOn,
    };

    try {
      return await this.send<{ id: string; token: string }>('POST', '/sessions', body);
    } catch (error) {
      // A session that an earlier run left open, for example when the backend stopped halfway, is closed first.
      const stale = String(error).match(/Session '([0-9a-f-]+)' is already open/);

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
