import { createMCPClient } from '@ai-sdk/mcp';
import type { ToolSet } from 'ai';
import type { CheckResult } from '../../checklist/types.js';

export const CHECK_TOOL = 'runCheck';

export type CheckServiceConnection = {
  tools: ToolSet;
  close(): Promise<void>;
};

/**
 * Connects to the check service, an MCP server outside the backend, and exposes its `runCheck` tool to the agent.
 */
export class CheckServiceClient {
  private readonly url: string;

  constructor(url: string) {
    this.url = url;
  }

  async connect(): Promise<CheckServiceConnection> {
    const client = await createMCPClient({
      clientName: 'review-backend',
      transport: { type: 'http', url: this.url },
    }).catch((error: Error) => {
      throw new Error(`Could not reach the check service at ${this.url}: ${error.message}`);
    });

    const definitions = await client.listTools();
    const tools = client.toolsFromDefinitions({
      ...definitions,
      tools: definitions.tools.filter(tool => tool.name === CHECK_TOOL),
    });

    if (!(CHECK_TOOL in tools)) {
      await client.close();

      throw new Error(`The check service at ${this.url} has no ${CHECK_TOOL} tool.`);
    }

    return { tools, close: () => client.close() };
  }

  static parseResult(output: unknown): CheckResult | null {
    const result = output as { isError?: boolean; content?: Array<{ type: string; text?: string }> } | null;
    const text = result?.content?.find(part => part.type === 'text')?.text;

    if (!text || result?.isError) {
      return null;
    }

    try {
      const parsed = JSON.parse(text) as CheckResult;

      return typeof parsed.checkId === 'string'
        && typeof parsed.verdict === 'string'
        && typeof parsed.severity === 'string'
        && Array.isArray(parsed.sources)
        ? parsed
        : null;
    } catch {
      return null;
    }
  }
}
