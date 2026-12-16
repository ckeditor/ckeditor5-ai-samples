import type { ToolSet } from 'ai';
import {
  COAUTHOR_DOCUMENT_TOOLS,
  connectCoauthorMcp,
  createCoauthorRequest,
  signToolkitToken,
  type CoauthorEnvironment,
  type CoauthorRequest,
} from './coauthor-api.js';
import type { CoauthorActor, WorkingCopy } from './coauthor-rest.js';
import { toSnapshotTarget, type CollaborationData, type DocumentSnapshot } from './snapshot.js';

export type { CoauthorActor, WorkingCopy } from './coauthor-rest.js';

export type SnapshotSessionTarget = {
  snapshot: DocumentSnapshot;
  collaborationData: CollaborationData;
};

export type CoauthorSnapshotConfig = CoauthorEnvironment & {
  bundleVersion: string;
  actor?: CoauthorActor;
  clientName?: string;
  toolNames?: readonly string[];
};

export type SnapshotDocumentSession = {
  readonly tools: ToolSet;
  readonly instructions: string;
  readWorkingCopy(): Promise<WorkingCopy>;
  readEdits(): Promise<string | null>;
  close(): Promise<void>;
};

const BACKEND_PERMISSIONS = ['sessions:open', 'sessions:read', 'sessions:close'];
const DEFAULT_ACTOR: CoauthorActor = { id: 'chat-agent', name: 'AI assistant' };

/**
 * Opens and manages Coauthor sessions on browser snapshots (`target.type: 'snapshot'`).
 * Edits stay in the working copy and are never applied on the server.
 */
export class CoauthorSnapshotSessions {
  private readonly environment: CoauthorEnvironment;
  private readonly bundleVersion: string;
  private readonly defaultActor: CoauthorActor;
  private readonly clientName: string;
  private readonly toolNames: readonly string[];
  private readonly send: CoauthorRequest;

  constructor({
    bundleVersion,
    actor = DEFAULT_ACTOR,
    clientName = 'chat-backend',
    toolNames = COAUTHOR_DOCUMENT_TOOLS,
    ...environment
  }: CoauthorSnapshotConfig) {
    this.environment = environment;
    this.bundleVersion = bundleVersion;
    this.defaultActor = actor;
    this.clientName = clientName;
    this.toolNames = toolNames;
    this.send = createCoauthorRequest(environment, () => signToolkitToken(environment, {
      auth: { toolkit: { permissions: BACKEND_PERMISSIONS, documents: { '*': {} } } },
    }, clientName));
  }

  async open(target: SnapshotSessionTarget, actor: CoauthorActor = this.defaultActor): Promise<SnapshotDocumentSession> {
    const session = await this.send<{ id: string; token: string }>('POST', '/sessions', {
      target: {
        type: 'snapshot',
        bundleVersion: this.bundleVersion,
        ...toSnapshotTarget(target.snapshot, target.collaborationData, actor.id),
      },
      actor,
      mode: 'direct',
    });

    try {
      const mcp = await connectCoauthorMcp(this.environment, {
        token: session.token,
        clientName: this.clientName,
        toolNames: this.toolNames,
      });

      const readWorkingCopy = () => this.send<WorkingCopy>('GET', `/sessions/${session.id}/working-copy`);

      return {
        tools: mcp.tools,
        instructions: mcp.instructions,
        readWorkingCopy,
        async readEdits() {
          const workingCopy = await readWorkingCopy();

          return workingCopy.workingCopyVersion > 0 ? workingCopy.html : null;
        },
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

  private closeSession(sessionId: string): Promise<void> {
    return this.send<void>('POST', `/sessions/${sessionId}/close`);
  }
}
