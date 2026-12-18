import { stringArgument, toolError, toolResult, type CallToolResult, type McpTools, type Tool } from 'ckeditor5-ai-samples-shared/backend/mcp-server';
import type { Person, SectionStore } from 'ckeditor5-ai-samples-shared/backend/section-store';
import type { CoauthorSessions } from './coauthor.js';

const SESSION_INPUT: Tool['inputSchema'] = {
  type: 'object',
  properties: { session: { type: 'string', description: 'The `session` returned by `open_section`.' } },
  required: ['session'],
};

const TOOLS: readonly Tool[] = [
  {
    name: 'list_sections',
    description: 'Lists all sections of the report with their `sectionId` and title.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'open_section',
    description: 'Opens a Coauthor editing session on a section. Returns a `session` id to pass to document tools (`readDocument`, `editDocument`, etc.).',
    inputSchema: {
      type: 'object',
      properties: { sectionId: { type: 'string', description: 'The `sectionId` from `list_sections`.' } },
      required: ['sectionId'],
    },
  },
  {
    name: 'save_section',
    description: 'Applies your edits as tracked suggestions and saves the section.',
    inputSchema: SESSION_INPUT,
  },
  {
    name: 'discard_section',
    description: 'Ends the editing session without saving.',
    inputSchema: SESSION_INPUT,
  },
];

type OpenSession = {
  sectionId: string;
  expiresAt: string;
};

export type SectionToolsConfig = {
  reportName: string;
  store: SectionStore;
  sessions: Pick<CoauthorSessions, 'open' | 'apply' | 'close'>;
  agent: Person;
};

export class SectionTools implements McpTools {
  readonly tools = TOOLS;

  private readonly reportName: string;
  private readonly store: SectionStore;
  private readonly sessions: Pick<CoauthorSessions, 'open' | 'apply' | 'close'>;
  private readonly agent: Person;
  private readonly openSessions = new Map<string, OpenSession>();

  constructor({ reportName, store, sessions, agent }: SectionToolsConfig) {
    this.reportName = reportName;
    this.store = store;
    this.sessions = sessions;
    this.agent = agent;
  }

  async call(name: string, args: Record<string, unknown> | undefined): Promise<CallToolResult> {
    try {
      switch (name) {
        case 'list_sections': return this.listSections();
        case 'open_section': return await this.openSection(stringArgument(args, 'sectionId'));
        case 'save_section': return await this.saveSection(stringArgument(args, 'session'));
        case 'discard_section': return await this.discardSection(stringArgument(args, 'session'));
        default: return toolError(`Unknown tool \`${name}\`.`);
      }
    } catch (error) {
      return toolError(error instanceof Error ? error.message : String(error));
    }
  }

  private listSections(): CallToolResult {
    const lines = this.store.list().map(section => `- \`${section.id}\`: ${section.title}`);

    return toolResult(`Sections of "${this.reportName}":\n${lines.join('\n')}`);
  }

  private async openSection(sectionId: string): Promise<CallToolResult> {
    const section = this.store.read(sectionId);

    if (!section) {
      return toolError(`No section has the id \`${sectionId}\`. Call \`list_sections\` first.`);
    }

    const session = await this.sessions.open(section);

    this.openSessions.set(session.id, { sectionId, expiresAt: session.expiresAt });

    return toolResult(
      `Opened \`${sectionId}\` (${section.title}). Pass \`session: "${session.id}"\` to the document tools. `
      + 'Call `save_section` when done.',
      { session: session.id },
    );
  }

  private async saveSection(sessionId: string): Promise<CallToolResult> {
    const open = this.openSessions.get(sessionId);

    if (!open) {
      return toolError(`No open session \`${sessionId}\`.`);
    }

    if (Date.parse(open.expiresAt) <= Date.now()) {
      await this.closeSession(sessionId);

      return toolError(`Session \`${sessionId}\` expired. Call \`open_section\` again.`);
    }

    const section = this.store.read(open.sectionId);

    if (!section) {
      await this.closeSession(sessionId);

      return toolError(`No section has the id \`${open.sectionId}\`.`);
    }

    const document = await this.sessions.apply(sessionId);

    if (document) {
      this.store.write(section.id, document, this.agent);
    }

    await this.closeSession(sessionId);

    return toolResult(document
      ? `Saved \`${section.id}\` (${section.title}) with tracked suggestions.`
      : `\`${section.id}\` had no edits.`);
  }

  private async discardSection(sessionId: string): Promise<CallToolResult> {
    const open = this.openSessions.get(sessionId);

    if (!open) {
      return toolError(`No open session \`${sessionId}\`.`);
    }

    await this.closeSession(sessionId);

    return toolResult(`Discarded edits to \`${open.sectionId}\`.`);
  }

  private async closeSession(sessionId: string): Promise<void> {
    this.openSessions.delete(sessionId);
    await this.sessions.close(sessionId).catch(() => {});
  }
}
