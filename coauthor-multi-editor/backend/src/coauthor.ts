import type { ToolSet } from 'ai';
import {
  COAUTHOR_DOCUMENT_TOOLS,
  applySession,
  connectCoauthorMcp,
  createCoauthorRequest,
  signToolkitToken,
  type CoauthorEnvironment,
  type CoauthorRequest,
} from 'ckeditor5-ai-samples-shared/backend/coauthor-api';
import type { EditorId, EditorInfo } from '../../editor/editors.js';
import type { EditMode, EditorOutcome, User } from './types.js';

export type CoauthorConfig = CoauthorEnvironment & {
  editors: readonly EditorInfo[];
};

export type CoauthorConnection = {
  tools: ToolSet;
  instructions: string;
  finish(): Promise<EditorOutcome[]>;
  close(): Promise<void>;
};

export type ToolResult = {
  content: Array<{ type: string; text?: string }>;
  isError?: boolean;
};

export type OpenSession = (input: { documentId: string; mode: EditMode }, options?: unknown) => Promise<ToolResult>;

const OPEN_SESSION = 'openSession';
const PERMISSIONS = ['sessions:open', 'sessions:read', 'sessions:tools', 'sessions:apply', 'sessions:close'];
const SESSION_ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/;

/**
 * Intercepts `openSession` calls for one chat turn: enforces the user's edit mode,
 * deduplicates to one session per editor, and records opened session IDs.
 */
export class SessionTracker {
  readonly sessions = new Map<EditorId, string>();

  private readonly editors: readonly EditorInfo[];
  private readonly mode: EditMode;
  private readonly open: OpenSession;
  private readonly answers = new Map<EditorId, Promise<ToolResult>>();

  constructor(editors: readonly EditorInfo[], mode: EditMode, open: OpenSession) {
    this.editors = editors;
    this.mode = mode;
    this.open = open;
  }

  openSession({ documentId }: { documentId: string }, options?: unknown): Promise<ToolResult> {
    const editor = this.editors.find(candidate => candidate.documentId === documentId);

    if (!editor) {
      return Promise.resolve({
        content: [{
          type: 'text',
          text: `There is no document '${documentId}'. The documents are: ${this.editors.map(candidate => `'${candidate.documentId}'`).join(', ')}.`,
        }],
        isError: true,
      });
    }

    let answer = this.answers.get(editor.id);

    if (!answer) {
      answer = this.openFor(editor, options);
      this.answers.set(editor.id, answer);
      answer.then(result => result.isError && this.answers.delete(editor.id), () => this.answers.delete(editor.id));
    }

    return answer;
  }

  private async openFor(editor: EditorInfo, options: unknown): Promise<ToolResult> {
    const result = await this.open({ documentId: editor.documentId, mode: this.mode }, options);

    if (result.isError) {
      return result;
    }

    const sessionId = SESSION_ID.exec(result.content.map(part => part.text ?? '').join('\n'))?.[0];

    if (!sessionId) {
      throw new Error(`The answer of openSession for '${editor.documentId}' names no session.`);
    }

    this.sessions.set(editor.id, sessionId);

    return result;
  }
}

/**
 * Connects the agent to Coauthor across all page editors for one chat turn,
 * signing a multi-document backend token and finishing or closing opened sessions.
 */
export class MultiEditorCoauthor {
  private readonly environment: CoauthorEnvironment;
  private readonly editors: readonly EditorInfo[];

  constructor({ editors, ...environment }: CoauthorConfig) {
    this.environment = environment;
    this.editors = editors;
  }

  async connect(mode: EditMode, user: User): Promise<CoauthorConnection> {
    const token = await this.signBackendToken(mode, user);
    const send = createCoauthorRequest(this.environment, async () => token);
    const mcp = await connectCoauthorMcp(this.environment, {
      token,
      clientName: 'chat-backend',
      toolNames: [OPEN_SESSION, ...COAUTHOR_DOCUMENT_TOOLS],
    });
    const { [OPEN_SESSION]: openSession, ...documentTools } = mcp.tools;
    const tracker = new SessionTracker(
      this.editors,
      mode,
      async (input, options) => await openSession.execute!(input, options as never) as ToolResult,
    );

    return {
      tools: {
        ...documentTools,
        [OPEN_SESSION]: {
          ...openSession,
          execute: (input: { documentId: string }, options?: unknown) => tracker.openSession(input, options),
        } as ToolSet[string],
      },
      instructions: mcp.instructions,
      finish: () => Promise.all(
        Array.from(tracker.sessions, ([editor, sessionId]) => this.finishSession(send, editor, sessionId)),
      ),
      close: async () => {
        await mcp.close();
        await Promise.all(Array.from(tracker.sessions.values(), sessionId => send<void>('POST', `/sessions/${sessionId}/close`)));
      },
    };
  }

  private signBackendToken(mode: EditMode, user: User): Promise<string> {
    return signToolkitToken(this.environment, {
      user: { id: `assistant-${user.id}`, name: `${user.name}'s assistant` },
      auth: {
        toolkit: {
          permissions: PERMISSIONS,
          documents: Object.fromEntries(this.editors.map(editor => [editor.documentId, {}])),
          ...(mode === 'suggest' ? { mode } : {}),
        },
      },
    });
  }

  private async finishSession(send: CoauthorRequest, editor: EditorId, sessionId: string): Promise<EditorOutcome> {
    try {
      const { workingCopyVersion } = await send<{ workingCopyVersion: number }>('GET', `/sessions/${sessionId}`);

      if (workingCopyVersion === 0) {
        return { editor, edited: false };
      }

      await applySession(send, sessionId, { endpoint: 'tools/finish' });

      return { editor, edited: true };
    } catch {
      return { editor, edited: false, error: 'Applying the edits failed.' };
    }
  }
}
