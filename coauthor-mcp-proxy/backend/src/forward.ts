import { toolError, type CallToolResult, type McpTools, type Tool } from 'ckeditor5-ai-samples-shared/backend/mcp-server';
import type { Section } from 'ckeditor5-ai-samples-shared/backend/section-store';
import type { CoauthorSessions } from './coauthor.js';

export const FORWARDED_TOOLS = [
  'getEditorGuidance',
  'readDocument',
  'searchDocument',
  'readComments',
  'readSuggestions',
  'validateHtml',
  'editDocument',
  'rewriteBlocks',
  'insertBlocks',
  'replaceBlocks',
  'moveBlocks',
  'removeBlocks',
];

type ToolForwardingSessions = Pick<CoauthorSessions, 'discoverTools' | 'has' | 'callTool'>;

/**
 * Exposes a chosen subset of Coauthor's document tools with a required `session`
 * parameter and forwards each tool call to that session.
 */
export class ForwardedTools implements McpTools {
  readonly instructions: string;
  readonly tools: readonly Tool[];

  private readonly sessions: ToolForwardingSessions;

  private constructor(sessions: ToolForwardingSessions, instructions: string, tools: readonly Tool[]) {
    this.sessions = sessions;
    this.instructions = instructions;
    this.tools = tools;
  }

  static async create(sessions: ToolForwardingSessions, sampleSection: Section): Promise<ForwardedTools> {
    const { instructions, tools } = await sessions.discoverTools(sampleSection);
    const availableNames = new Set(tools.map(tool => tool.name));
    const missing = FORWARDED_TOOLS.filter(name => !availableNames.has(name));

    if (missing.length) {
      throw new Error(`Coauthor has no ${missing.join(', ')}. It has ${[...availableNames].join(', ')}.`);
    }

    const forwardedTools = tools
      .filter(tool => FORWARDED_TOOLS.includes(tool.name))
      .map(tool => ForwardedTools.addSessionParameter(tool));

    return new ForwardedTools(sessions, instructions, forwardedTools);
  }

  async call(name: string, args: Record<string, unknown> = {}): Promise<CallToolResult> {
    const { session, ...toolArgs } = args;

    if (typeof session !== 'string' || !this.sessions.has(session)) {
      return toolError(
        `No section is open with the session \`${String(session)}\`. `
        + 'Call `open_section`, and pass the `session` that it returns.',
      );
    }

    try {
      return await this.sessions.callTool(session, name, toolArgs);
    } catch (error) {
      return toolError(error instanceof Error ? error.message : String(error));
    }
  }

  private static addSessionParameter(tool: Tool): Tool {
    return {
      ...tool,
      inputSchema: {
        ...tool.inputSchema,
        properties: {
          session: { type: 'string', description: 'The `session` that `open_section` returned for the section.' },
          ...tool.inputSchema.properties,
        },
        required: ['session', ...(tool.inputSchema.required ?? [])],
      },
    };
  }
}
