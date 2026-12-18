import { toolError, type CallToolResult, type McpResource, type McpTools, type Tool } from 'ckeditor5-ai-samples-shared/backend/mcp-server';

export class ReportMcp implements McpTools {
  readonly instructions?: string;
  readonly tools: readonly Tool[];
  readonly resources?: readonly McpResource[];

  private readonly sectionTools: McpTools;
  private readonly coauthorTools: McpTools;
  private readonly sectionToolNames: Set<string>;
  private readonly coauthorToolNames: Set<string>;

  constructor(sectionTools: McpTools, coauthorTools: McpTools) {
    this.sectionTools = sectionTools;
    this.coauthorTools = coauthorTools;
    this.sectionToolNames = new Set(sectionTools.tools.map(tool => tool.name));
    this.coauthorToolNames = new Set(coauthorTools.tools.map(tool => tool.name));
    this.instructions = coauthorTools.instructions;
    this.tools = [...sectionTools.tools, ...coauthorTools.tools];
    this.resources = sectionTools.resources;
  }

  async call(name: string, args: Record<string, unknown> | undefined): Promise<CallToolResult> {
    if (this.sectionToolNames.has(name)) {
      return await this.sectionTools.call(name, args);
    }

    if (this.coauthorToolNames.has(name)) {
      return await this.coauthorTools.call(name, args);
    }

    return toolError(`The report has no tool \`${name}\`.`);
  }
}
