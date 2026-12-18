import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import {
  createCoauthorRequest,
  signToolkitToken,
  toolkitUrl,
  type CoauthorEnvironment,
} from 'ckeditor5-ai-samples-shared/backend/coauthor-rest';
import type { CallToolResult, Tool } from 'ckeditor5-ai-samples-shared/backend/mcp-server';
import type { Person, Section } from 'ckeditor5-ai-samples-shared/backend/section-store';
import {
  fromUploadedDocument,
  toUploadedDocument,
  type EditorDocument,
  type UploadedDocument,
} from 'ckeditor5-ai-samples-shared/backend/uploaded-document';

export type CoauthorConfig = CoauthorEnvironment & {
  bundleVersion: string;
  agent: Person;
  users: readonly Person[];
};

export type SectionSession = {
  id: string;
  expiresAt: string;
};

export type ToolCatalog = {
  instructions: string;
  tools: Tool[];
};

export const SESSION_SECONDS = 15 * 60;

const BACKEND_PERMISSIONS = ['sessions:open', 'sessions:read', 'sessions:apply', 'sessions:close'];
const INSTRUCTIONS_URI = 'editor://instructions';
const APPLY_ATTEMPTS = 5;

type SessionToken = { id: string; token: string; expiresAt: string };
type ActiveSession = { client: Client; expiryTimer: NodeJS.Timeout };
type CoauthorRequest = ReturnType<typeof createCoauthorRequest>;

/**
 * Manages the full Coauthor session lifecycle: REST session open/apply/close,
 * per-session tokens, live MCP client connections, and automatic expiry cleanup.
 */
export class CoauthorSessions {
  private readonly mcpUrl: string;
  private readonly bundleVersion: string;
  private readonly agent: Person;
  private readonly users: readonly Person[];
  private readonly send: CoauthorRequest;
  private readonly activeSessions = new Map<string, ActiveSession>();

  constructor({ bundleVersion, agent, users, ...environment }: CoauthorConfig) {
    this.mcpUrl = `${toolkitUrl(environment)}/mcp`;
    this.bundleVersion = bundleVersion;
    this.agent = agent;
    this.users = users;
    this.send = createCoauthorRequest(environment, () => signToolkitToken(environment, {
      auth: { toolkit: { permissions: BACKEND_PERMISSIONS, documents: { '*': {} }, mode: 'suggest' } },
    }, 'report-app'));
  }

  async open(section: Section): Promise<SectionSession> {
    const { id, token, expiresAt } = await this.createSession(section);

    let client: Client;

    try {
      client = await this.createMcpClient(token);
    } catch (error) {
      await this.send<void>('POST', `/sessions/${id}/close`).catch(() => {});

      throw error;
    }

    const ttlMs = Math.max(0, Date.parse(expiresAt) - Date.now());
    const expiryTimer = setTimeout(() => void this.disconnectClient(id), ttlMs).unref();

    this.activeSessions.set(id, { client, expiryTimer });

    return { id, expiresAt };
  }

  has(sessionId: string): boolean {
    return this.activeSessions.has(sessionId);
  }

  async callTool(sessionId: string, name: string, args: Record<string, unknown>): Promise<CallToolResult> {
    const active = this.activeSessions.get(sessionId);

    if (!active) {
      throw new Error(`No active Coauthor session with id \`${sessionId}\`.`);
    }

    return await active.client.callTool({ name, arguments: args }) as CallToolResult;
  }

  async apply(sessionId: string): Promise<EditorDocument | null> {
    const { workingCopyVersion } = await this.send<{ workingCopyVersion: number }>('GET', `/sessions/${sessionId}`);

    if (workingCopyVersion === 0) {
      return null;
    }

    for (let attempt = 1; ; attempt++) {
      try {
        await this.send('POST', `/sessions/${sessionId}/apply`);
        break;
      } catch (error) {
        if (attempt === APPLY_ATTEMPTS || !(error instanceof Error && error.message.includes('apply-unfinished'))) {
          throw error;
        }
      }
    }

    const { document } = await this.send<{ document: UploadedDocument }>('GET', `/sessions/${sessionId}/document`);

    return fromUploadedDocument(document);
  }

  async close(sessionId: string): Promise<void> {
    await this.disconnectClient(sessionId);
    await this.send<void>('POST', `/sessions/${sessionId}/close`);
  }

  async discoverTools(sampleSection: Section): Promise<ToolCatalog> {
    const session = await this.createSession(sampleSection);
    let client: Client | undefined;

    try {
      client = await this.createMcpClient(session.token);

      const { tools } = await client.listTools();
      const instructions = await this.readInstructions(client);

      return { instructions, tools };
    } finally {
      await client?.close().catch(() => {});
      await this.send<void>('POST', `/sessions/${session.id}/close`).catch(() => {});
    }
  }

  private async createSession(section: Section): Promise<SessionToken> {
    const session = await this.send<Partial<SessionToken>>('POST', '/sessions', {
      target: { type: 'uploaded', bundleVersion: this.bundleVersion, document: toUploadedDocument(section, this.users) },
      actor: this.agent,
      mode: 'suggest',
      expiresIn: SESSION_SECONDS,
    });

    if (!session.id || !session.token || !session.expiresAt) {
      throw new Error(`Coauthor answered POST /sessions without the id, token or expiresAt of the session: ${Object.keys(session).join(', ')}.`);
    }

    return session as SessionToken;
  }

  private async disconnectClient(sessionId: string): Promise<void> {
    const active = this.activeSessions.get(sessionId);

    if (!active) {
      return;
    }

    this.activeSessions.delete(sessionId);
    clearTimeout(active.expiryTimer);
    await active.client.close().catch(() => {});
  }

  private async createMcpClient(token: string): Promise<Client> {
    const client = new Client({ name: 'report-app', version: '1.0.0' });
    const transport = new StreamableHTTPClientTransport(new URL(this.mcpUrl), {
      authProvider: { token: async () => token },
    });

    await client.connect(transport);

    return client;
  }

  private async readInstructions(client: Client): Promise<string> {
    const instructions = client.getInstructions();

    if (instructions) {
      return instructions;
    }

    const resource = await client.readResource({ uri: INSTRUCTIONS_URI });

    return resource.contents
      .map(content => ('text' in content ? content.text : ''))
      .join('\n');
  }
}
